import { AbcProj } from '../../src/hapler/model/abc/AbcProj';
import path from 'path';
import fs from 'fs';
import { AbcBuilder } from '../../src/hapler/builder/abc/AbcBuilder';
import { MirBuilder } from '../../src/hapler/builder/mir/MirBuilder';
import Logger, { LOG_LEVEL, LOG_MODULE_TYPE } from '../../src/utils/logger';
import { MirProj } from '../../src/hapler/model/mir/MirProj';
import { Scene } from '../../src/Scene';
import { SceneConfig, Sdk } from '../../src/Config';
import { DummyMainCreater } from '../../src/core/common/DummyMainCreater';
import { PointerAnalysisConfig } from '../../src/callgraph/pointerAnalysis/PointerAnalysisConfig';
import { PointerAnalysis } from '../../src/callgraph/pointerAnalysis/PointerAnalysis';
import { TaintAnalysisChecker } from '../../src/HapFlow/TaintAnalysis';
import { TaintAnalysisSolver } from '../../src/HapFlow/TaintAnalysisSolver';
import { ArkBuilder } from '../../src/hapler/builder/arkir/ArkBuilder';

// 配置日志
const logPath = 'out/ArkAnalyzer.log';
const logger = Logger.getLogger(LOG_MODULE_TYPE.TOOL, 'InferArrayTest');
Logger.configure(logPath, LOG_LEVEL.ERROR, LOG_LEVEL.ERROR);

// 源目录
const sourceRoot = 'D:/Elouan/Research/Hapler-lab/ArkDroidBench-jsons';

// 获取所有类别目录
const categoryDirs = fs.readdirSync(sourceRoot, { withFileTypes: true })
    .filter(dirent => dirent.isDirectory())
    .map(dirent => dirent.name);

// 遍历类别目录和应用目录
for (const category of categoryDirs) {
    if (category === '.git') {
        continue;
    }
    const categoryPath = path.join(sourceRoot, category);
    const appDirs = fs.readdirSync(categoryPath, { withFileTypes: true })
        .filter(dirent => dirent.isDirectory())
        .map(dirent => dirent.name);

    for (const appName of appDirs) {
        const jsonPath = path.join(sourceRoot, category, appName, `${appName}_all.json`);
        const outputDir = `output/${category}/${appName}`;

        // 打印当前处理的 JSON 文件
        console.log(`正在处理 JSON 文件：${jsonPath}`);

        // 确保 JSON 文件存在
        if (!fs.existsSync(jsonPath)) {
            console.log(`跳过 ${jsonPath}：文件不存在`);
            continue;
        }

        try {
            // 记录开始时间
            const startTime = performance.now();

            // 构建 ABC 项目
            let abcProj: AbcProj;
            try {
                let abcBuilder = new AbcBuilder();
                abcProj = abcBuilder.build(jsonPath);
            } catch (error: any) {
                console.error(`构建 ABC 项目失败（${jsonPath}）：${error.message}`);
                logger.error(`构建 ABC 项目失败（${jsonPath}）：${error.stack}`);
                continue; // 跳到下一个 JSON 文件
            }

            // 构建 MIR 项目
            let mirProj: MirProj;
            try {
                let mirBuilder = new MirBuilder(abcProj);
                mirProj = mirBuilder.build();
            } catch (error: any) {
                console.error(`构建 MIR 项目失败（${jsonPath}）：${error.message}`);
                logger.error(`构建 MIR 项目失败（${jsonPath}）：${error.stack}`);
                continue;
            }

            // 构建 ArkIR 和 Scene
            let scene: Scene;
            try {
                let arkBuilder = new ArkBuilder(mirProj);
                scene = arkBuilder.build();
            } catch (error: any) {
                console.error(`构建 ArkIR 和 Scene 失败（${jsonPath}）：${error.message}`);
                logger.error(`构建 ArkIR 和 Scene 失败（${jsonPath}）：${error.stack}`);
                continue;
            }

            // 配置场景
            try {
                const prjDir = "tests/resources/desugaring";
                let config = new SceneConfig();
                config.buildFromProjectDir(prjDir);
                scene["options"] = config.getOptions();

                let sdk: Sdk = {
                    name: 'ohos',
                    path: 'C:/Program Files/Huawei/DevEco Studio/sdk/default/openharmony/ets',
                    moduleName: ''
                };

                if (!sdk.moduleName) {
                    scene["buildSdk"](sdk.name, sdk.path);
                    scene["projectSdkMap"].set(sdk.name, sdk);
                } else {
                    let moduleSdks = scene["moduleSdkMap"].get(sdk.moduleName);
                    if (moduleSdks) {
                        moduleSdks.push(sdk);
                    } else {
                        scene["moduleSdkMap"].set(sdk.moduleName, [sdk]);
                    }
                }
            } catch (error: any) {
                console.error(`配置场景失败（${jsonPath}）：${error.message}`);
                logger.error(`配置场景失败（${jsonPath}）：${error.stack}`);
                continue;
            }

            // 类型推断
            try {
                scene.inferTypes();
            } catch (error: any) {
                console.error(`类型推断失败（${jsonPath}）：${error.message}`);
                logger.error(`类型推断失败（${jsonPath}）：${error.stack}`);
                continue;
            }

            // 创建虚拟主函数
            let entry;
            try {
                const creater = new DummyMainCreater(scene);
                creater.createDummyMain();
                entry = creater.getDummyMain();
            } catch (error: any) {
                console.error(`创建虚拟主函数失败（${jsonPath}）：${error.message}`);
                logger.error(`创建虚拟主函数失败（${jsonPath}）：${error.stack}`);
                continue;
            }

            // 执行指针分析
            let pta;
            try {
                let ptaConfig = PointerAnalysisConfig.create(1, "./out");
                pta = PointerAnalysis.pointerAnalysisForWholeProject(scene, ptaConfig);
            } catch (error: any) {
                console.error(`指针分析失败（${jsonPath}）：${error.message}`);
                logger.error(`指针分析失败（${jsonPath}）：${error.stack}`);
                continue;
            }

            // 执行污点分析
            try {
                const problem = new TaintAnalysisChecker([...entry.getCfg()!.getBlocks()][0].getStmts()[entry.getParameters().length], entry, pta);
                problem.addSinksFromJson("tests/resources/hapFlow/sink_gpt4.jsonl");
                problem.addSourcesFromJson("tests/resources/hapFlow/source_gpt4.jsonl");
                const solver = new TaintAnalysisSolver(problem, scene, pta);
                solver.solve();
                const o = problem.getOutcome();
                logger.info(`====== 污点分析完成：${jsonPath}`);
            } catch (error: any) {
                console.error(`污点分析失败（${jsonPath}）：${error.message}`);
                logger.error(`污点分析失败（${jsonPath}）：${error.stack}`);
                continue;
            }

            // 打印完成信息
            console.log(`完成处理 ${jsonPath}`);
        } catch (error: any) {
            // 捕获未预期的错误（理论上不会触发，因为每个阶段都有单独的 try...catch）
            console.error(`处理 ${jsonPath} 时发生未预期错误：${error.message}`);
            logger.error(`处理 ${jsonPath} 时发生未预期错误：${error.stack}`);
            console.log(`继续处理下一个 JSON 文件`);
        }
    }
}