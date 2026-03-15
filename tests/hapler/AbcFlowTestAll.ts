import { AbcProj } from '../../src/hapler/model/abc/AbcProj';
import path from 'path';
import fs from 'fs';
import { AbcBuilder } from '../../src/hapler/builder/abc/AbcBuilder';
import { MirBuilder } from '../../src/hapler/builder/mir/MirBuilder';
import Logger, { LOG_LEVEL, LOG_MODULE_TYPE } from '../../src/utils/logger';
import { MirProj } from '../../src/hapler/model/mir/MirProj';
import { Scene } from '../../src/Scene';
import { SceneConfig } from '../../src/Config';
import { DummyMainCreater } from '../../src/core/common/DummyMainCreater';
import { PointerAnalysisConfig } from '../../src/callgraph/pointerAnalysis/PointerAnalysisConfig';
import { PointerAnalysis } from '../../src/callgraph/pointerAnalysis/PointerAnalysis';
import { TaintAnalysisChecker } from '../../src/hapflow/TaintAnalysis';
import { TaintAnalysisSolver } from '../../src/hapflow/TaintAnalysisSolver';
import { ArkBuilder } from '../../src/hapler/builder/arkir/ArkBuilder';

// 配置日志
const logPath = 'out/log/Hapler.log';
Logger.configure(logPath, LOG_LEVEL.ERROR, LOG_LEVEL.ERROR);
const logger = Logger.getLogger(LOG_MODULE_TYPE.HAPLER, 'AbcFlowTestAll');

// 获取hapbench的数据泄漏标签
const hapBenchLabelPath = 'tests/resources/hapflow/HapBenchLabel.json';
let hapBenchLabels: any;
try {
    const labelData = fs.readFileSync(hapBenchLabelPath, 'utf8');
    hapBenchLabels = JSON.parse(labelData);
} catch (error) {
    console.error(`无法读取或解析 ${hapBenchLabelPath}: ${error}`);
    process.exit(1);
}

// 源目录
const sourceRoot = 'tests/hapler/input/HapBench-Jsons-New';

// 获取所有类别目录
const categoryDirs = fs.readdirSync(sourceRoot, { withFileTypes: true })
    .filter(dirent => dirent.isDirectory())
    .map(dirent => dirent.name);

// 初始化TP, FP, TN, FN计数器
let TP = 0, FP = 0, TN = 0, FN = 0;

// 遍历类别目录和应用目录
for (const category of categoryDirs) {
    if (category === '.git') {
        continue;
    }
    const categoryPath = path.join(sourceRoot, category);
    const appNames = fs.readdirSync(categoryPath, { withFileTypes: true })
        .filter(dirent => dirent.isDirectory())
        .map(dirent => dirent.name);

    for (const appName of appNames) {
        const appDir = path.join(sourceRoot, category, appName);
        const codeDir = path.join(appDir, "codes");
        const recodePath = path.join(appDir, `${appName}_detail_records.json`);
        const literalPath = path.join(appDir, `${appName}_detail_literal.json`);
        const outputDir = `out/${category}/${appName}`;

        // 打印当前处理的 JSON 文件
        console.log(`正在处理app: ${appDir}`);

        // 确保codeDir、recodePath和literalPath存在
        if (!fs.existsSync(codeDir)) {
            console.error(`codeDir ${codeDir}: 目录不存在`);
            continue;
        }
        if (!fs.existsSync(recodePath)) {
            console.error(`recodePath ${recodePath}: 文件不存在`);
            continue;
        }
        if (!fs.existsSync(literalPath)) {
            console.error(`literalPath ${literalPath}: 文件不存在`);
            continue;
        }

        try {
            // 构建 ABC 项目
            let abcProj: AbcProj;
            try {
                let abcBuilder = new AbcBuilder();
                abcProj = abcBuilder.build(
                    codeDir,
                    recodePath,
                    literalPath
                );
            } catch (error: any) {
                console.error(`构建 ABC 项目失败 (${appDir}): ${error.message}`);
                logger.error(`构建 ABC 项目失败 (${appDir}): ${error.stack}`);
                continue; // 跳到下一个 JSON 文件
            }

            // 构建 MIR 项目
            let mirProj: MirProj;
            try {
                let mirBuilder = new MirBuilder(abcProj);
                mirProj = mirBuilder.build();
            } catch (error: any) {
                console.error(`构建 MIR 项目失败 (${appDir}): ${error.message}`);
                logger.error(`构建 MIR 项目失败 (${appDir}): ${error.stack}`);
                continue;
            }

            // 构建Scene
            let scene: Scene;
            try {
                let arkBuilder = new ArkBuilder();
                scene = arkBuilder.fromProject(mirProj);
            } catch (error: any) {
                console.error(`构建 Scene 失败 (${appDir}): ${error.message}`);
                logger.error(`构建 Scene 失败 (${appDir}): ${error.stack}`);
                continue;
            }

            // 配置SDK
            try {
                let defaultConfigFile = "config/arkanalyzer.json"
                let defaultConfig = JSON.parse(fs.readFileSync(defaultConfigFile, 'utf8'));
                let sceneConfig: SceneConfig = new SceneConfig(defaultConfig);
                sceneConfig.buildFromJson("tests/resources/hapler/HaplerTest.json")
                scene.buildBasicInfo(sceneConfig);
            } catch (error: any) {
                console.error(`配置SDK失败 (${appDir}) ${error.message}`);
                logger.error(`配置SDK失败 (${appDir}) ${error.stack}`);
                continue;
            }

            // 类型推断
            try {
                scene.inferTypes();
            } catch (error: any) {
                console.error(`类型推断失败 (${appDir}): ${error.message}`);
                logger.error(`类型推断失败 (${appDir}): ${error.stack}`);
                continue;
            }

            // 创建虚拟主函数
            let entry;
            try {
                const creater = new DummyMainCreater(scene);
                creater.createDummyMain();
                entry = creater.getDummyMain();
            } catch (error: any) {
                console.error(`创建虚拟主函数失败 (${appDir}): ${error.message}`);
                logger.error(`创建虚拟主函数失败 (${appDir}): ${error.stack}`);
                continue;
            }

            // 执行指针分析
            let pta;
            try {
                let ptaConfig = PointerAnalysisConfig.create(1, "./out");
                pta = PointerAnalysis.pointerAnalysisForWholeProject(scene, ptaConfig);
            } catch (error: any) {
                console.error(`指针分析失败 (${appDir}): ${error.message}`);
                logger.error(`指针分析失败 (${appDir}): ${error.stack}`);
                continue;
            }

            // 执行污点分析
            try {
                const problem = new TaintAnalysisChecker([...entry.getCfg()!.getBlocks()][0].getStmts()[entry.getParameters().length], entry, pta);
                problem.addSinksFromJson("tests/resources/hapflow/sink_gpt4.jsonl");
                problem.addSourcesFromJson("tests/resources/hapflow/source_gpt4.jsonl");
                const solver = new TaintAnalysisSolver(problem, scene, pta);
                solver.solve();
                const o = problem.getOutcome();
                if (hapBenchLabels[category] && hapBenchLabels[category][appName]) {
                    const expectedLeakage = hapBenchLabels[category][appName]["leakage"];
                    hapBenchLabels[category][appName]["detected"] = o.length;
                    if (o.length > 0 && expectedLeakage) TP++;
                    else if (o.length > 0 && !expectedLeakage) FP++;
                    else if (o.length === 0 && expectedLeakage) FN++;
                    else if (o.length === 0 && !expectedLeakage) TN++;
                } else {
                    console.error(`未找到 ${category}/${appName} 的预期泄漏标签`);
                }
            } catch (error: any) {
                console.error(`污点分析失败 (${appDir}): ${error}`);
                continue;
            }

            // 打印完成信息
            console.log(`完成处理 ${appDir}`);
        } catch (error: any) {
            // 捕获未预期的错误（理论上不会触发，因为每个阶段都有单独的 try...catch）
            console.error(`处理 ${appDir} 时发生未预期错误：${error}`);
            continue;
        }
    }
}

// 计算precision和recall
const precision = TP + FP === 0 ? 0 : parseFloat((TP / (TP + FP)).toFixed(4));
const recall = TP + FN === 0 ? 0 : parseFloat((TP / (TP + FN)).toFixed(4));
hapBenchLabels["Summary"] = {
    "TP": TP,
    "FP": FP,
    "TN": TN,
    "FN": FN,
    "Precision": precision,
    "Recall": recall
}

// 保存包含检测结果的标签文件
const outputLabelPath = 'out/AbcFlow/HapBenchDetected.json';
try {
    // 如果目录不存在，则创建目录
    const outputDir = path.dirname(outputLabelPath);
    fs.mkdirSync(outputDir, { recursive: true });
    fs.writeFileSync(outputLabelPath, JSON.stringify(hapBenchLabels), 'utf8');
    console.log(`检测结果已保存到 ${outputLabelPath}`);
} catch (error) {
    console.error(`无法保存检测结果到 ${outputLabelPath}: ${error}`);
}