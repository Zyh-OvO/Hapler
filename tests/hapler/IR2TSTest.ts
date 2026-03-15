import { AbcProj } from '../../src/hapler/model/abc/AbcProj';
import path from 'path';
import fs from 'fs';
import { AbcBuilder } from '../../src/hapler/builder/abc/AbcBuilder';
import { AbcDotBuilder } from '../../src/hapler/builder/abc/AbcDotBuilder';
import { MirBuilder } from '../../src/hapler/builder/mir/MirBuilder';
import { MirDotBuilder } from '../../src/hapler/utils/MirDotBuilder';
// import Logger, { LOG_LEVEL, LOG_MODULE_TYPE } from '../../src/hapler/utils/logger';
import Logger, { LOG_LEVEL, LOG_MODULE_TYPE } from '../../src/utils/logger';
import { Mir2Text } from '../../src/hapler/pass/mir/funcs/Mir2Text';
import { ArkBuilder } from '../../src/hapler/builder/arkir/ArkBuilder';
import { MirProj } from '../../src/hapler/model/mir/MirProj';
import { Scene } from '../../src/Scene';
import { ScenePrinter } from '../../src/save/PrinterBuilder';
import { SceneConfig, Sdk } from '../../src/Config';
import { DummyMainCreater } from '../../src/core/common/DummyMainCreater';
import { PointerAnalysisConfig } from '../../src/callgraph/pointerAnalysis/PointerAnalysisConfig';
import { PointerAnalysis } from '../../src/callgraph/pointerAnalysis/PointerAnalysis';
import { TaintAnalysisChecker } from '../../src/HapFlow/TaintAnalysis';
import { TaintAnalysisSolver } from '../../src/HapFlow/TaintAnalysisSolver';

// const logPath = 'targets/log/Abc2ArkIR.log';
// const logger = Logger.getLogger(LOG_MODULE_TYPE.ABC2ARKIR, 'Abc2ArkIRTest');
// Logger.configure(logPath, LOG_LEVEL.DEBUG, LOG_LEVEL.DEBUG);

const logPath = 'out/ArkAnalyzer.log';
const logger = Logger.getLogger(LOG_MODULE_TYPE.TOOL, 'InferArrayTest');
Logger.configure(logPath, LOG_LEVEL.ERROR, LOG_LEVEL.ERROR);

// 记录开始时间
const startTime = performance.now();

let abcBuilder: AbcBuilder = new AbcBuilder();

// let abcProj: AbcProj = abcBuilder.build("./tests/hapler/input/apps/app_Calc_Demo.json");
// let abcProj: AbcProj = abcBuilder.build("./tests/hapler/input/apps/app_Clock_Demo.json");
// let abcProj: AbcProj = abcBuilder.build("./tests/hapler/input/apps/app_kikaInput.json");
 let abcProj: AbcProj = abcBuilder.build("D:/Elouan/Research/ArkAnything/abc2ArkIR/tests/resources/hapler/test/jsons/modules_all.json");
// let abcProj: AbcProj = abcBuilder.build("./test/input/apps/app_AudioPicker.json");
// let abcProj: AbcProj = abcBuilder.build("./test/input/apps/app_SettingsData.json");
// let abcProj: AbcProj = abcBuilder.build("./test/input/apps/app_ScreenShot.json");
// let abcProj: AbcProj = abcBuilder.build("./test/input/apps/app_MobileDataSettings.json");
// let abcProj: AbcProj = abcBuilder.build("./test/input/apps/app_SystemUI.json");
// let abcProj: AbcProj = abcBuilder.build("./test/input/apps/app_SecurityPrivacyCenter.json");
// let abcProj: AbcProj = abcBuilder.build("./test/input/apps/app_SystemUI-VolumePanel.json");
// let abcProj: AbcProj = abcBuilder.build("./test/input/apps/app_SystemUI-NavigationBar.json");
// let abcProj: AbcProj = abcBuilder.build("./test/input/apps/app_SystemUI-SystemDialog.json");

// let abcProj: AbcProj = abcBuilder.build("./tests/hapler/input/demos/demo_branch_loop.json");
// let abcProj: AbcProj = abcBuilder.build("./tests/hapler/input/demos/demo_all2.json");

let outputDir = 'output/this_abc_have_60_tp_all';

// build abcDot
let abcDotBuilder = new AbcDotBuilder();
abcDotBuilder.build(abcProj, `${outputDir}/abcdot`);

let mirBuilder: MirBuilder = new MirBuilder(abcProj);
// mirBuilder.build();
let mirProj: MirProj = mirBuilder.build();

// build mirDot
let mirDotBuilder = new MirDotBuilder();
mirDotBuilder.build(mirProj, `${outputDir}/mirdot`);

let arkBuilder: ArkBuilder = new ArkBuilder();
let scene: Scene = arkBuilder.fromProject(mirProj);

const prjDir = "tests/resources/desugaring";
let config: SceneConfig = new SceneConfig();
config.buildFromProjectDir(prjDir);

scene["options"] = config.getOptions();

let sdk: Sdk = {
    name: 'ohos',
    path: 'C:/Program Files/Huawei/DevEco Studio/sdk/default/openharmony/ets',
    moduleName: ''
}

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


scene.inferTypes();

// let arkDotPrinter = new ScenePrinter(scene, `${outputDir}/arkdot`, { noMethodBody: false, pureTs: true });
// arkDotPrinter.dumpToDot();

// build ts
let tsPrinter = new ScenePrinter(scene, `${outputDir}/ts`, { noMethodBody: false, pureTs: true });
tsPrinter.dumpToTs();
// tsPrinter.dumpToIR();
// tsPrinter.dumpToJson();

debugger;

//
const creater = new DummyMainCreater(scene);
creater.createDummyMain();
let entry = creater.getDummyMain();

let ptaConfig = PointerAnalysisConfig.create(1, "./out");
let pta : PointerAnalysis | undefined = PointerAnalysis.pointerAnalysisForWholeProject(scene, ptaConfig);
// let pta = undefined

const problem = new TaintAnalysisChecker([...entry.getCfg()!.getBlocks()][0].getStmts()[entry.getParameters().length], entry, pta);
problem.addSinksFromJson("tests/resources/HapFlow/sink_gpt4.jsonl");
problem.addSourcesFromJson("tests/resources/HapFlow/source_gpt4.jsonl");
const solver = new TaintAnalysisSolver(problem, scene, pta);
solver.solve();
const o = problem.getOutcome()
logger.info('====== Taint Analysis Done');
debugger
//