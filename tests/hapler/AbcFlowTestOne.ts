import { AbcProj } from '../../src/hapler/model/abc/AbcProj';
import fs from 'fs';
import { AbcBuilder } from '../../src/hapler/builder/abc/AbcBuilder';
import { AbcDotBuilder } from '../../src/hapler/builder/abc/AbcDotBuilder';
import { MirBuilder } from '../../src/hapler/builder/mir/MirBuilder';
import { MirDotBuilder } from '../../src/hapler/builder/mir/MirDotBuilder';
import Logger, { LOG_LEVEL, LOG_MODULE_TYPE } from '../../src/utils/logger';
import { ArkBuilder } from '../../src/hapler/builder/arkir/ArkBuilder';
import { MirProj } from '../../src/hapler/model/mir/MirProj';
import { Scene } from '../../src/Scene';
import { ScenePrinter } from '../../src/save/PrinterBuilder';
import { SceneConfig } from '../../src/Config';
import { DummyMainCreater } from '../../src/core/common/DummyMainCreater';
import { PointerAnalysisConfig } from '../../src/callgraph/pointerAnalysis/PointerAnalysisConfig';
import { PointerAnalysis } from '../../src/callgraph/pointerAnalysis/PointerAnalysis';
import { TaintAnalysisChecker } from '../../src/hapflow/TaintAnalysis';
import { TaintAnalysisSolver } from '../../src/hapflow/TaintAnalysisSolver';

const logPath = 'out/log/AbcFlowTestOne.log';
Logger.configure(logPath, LOG_LEVEL.INFO, LOG_LEVEL.INFO);
const logger = Logger.getLogger(LOG_MODULE_TYPE.HAPLER, 'AbcFlowTestOne');

const category = 'GeneralArkTS';
const projName = 'VirtualDispatch1';
const outputDir = `out/${category}/${projName}`;
const jsonDir = `tests/hapler/input/HapBench-Jsons-New/${category}/${projName}`;

// build abcProj
let abcBuilder: AbcBuilder = new AbcBuilder();
let abcProj: AbcProj = abcBuilder.build(
    `${jsonDir}/codes`,
    `${jsonDir}/${projName}_detail_records.json`,
    `${jsonDir}/${projName}_detail_literal.json`
);

// build abcDot
let abcDotBuilder = new AbcDotBuilder();
abcDotBuilder.build(abcProj, `${outputDir}/abcdot`);

// build mirProj
let mirBuilder: MirBuilder = new MirBuilder(abcProj);
let mirProj: MirProj = mirBuilder.build();

// build mirDot
let mirDotBuilder = new MirDotBuilder();
mirDotBuilder.build(mirProj, `${outputDir}/mirdot`);

// build scene
let arkBuilder: ArkBuilder = new ArkBuilder(mirProj);
let scene: Scene = arkBuilder.build();

// const prjDir = "tests/resources/desugaring";
// let config: SceneConfig = new SceneConfig();
// config.buildFromProjectDir(prjDir);

// scene["options"] = config.getOptions();

// let sdk: Sdk = {
//     name: 'ohos',
//     path: '/home/yuhui/hdd/ohsdk/default/openharmony/ets',
//     moduleName: ''
// }

// if (!sdk.moduleName) {
//     scene["buildSdk"](sdk.name, sdk.path);
//     scene["projectSdkMap"].set(sdk.name, sdk);
// } else {
//     let moduleSdks = scene["moduleSdkMap"].get(sdk.moduleName);
//     if (moduleSdks) {
//         moduleSdks.push(sdk);
//     } else {
//         scene["moduleSdkMap"].set(sdk.moduleName, [sdk]);
//     }
// }
// scene.inferTypes();

// infer type
let defaultConfigFile = "config/arkanalyzer.json"
let defaultConfig = JSON.parse(fs.readFileSync(defaultConfigFile, 'utf8'));
let sceneConfig: SceneConfig = new SceneConfig(defaultConfig);
sceneConfig.buildFromJson("tests/resources/hapler/HaplerTest.json")
scene.buildBasicInfo(sceneConfig);
scene.inferTypes();

// build arkDot
let arkDotPrinter = new ScenePrinter(scene, `${outputDir}/arkdot`, { noMethodBody: false, pureTs: true });
arkDotPrinter.dumpToDot();

// build ts
let tsPrinter = new ScenePrinter(scene, `${outputDir}/ts`, { noMethodBody: false, pureTs: true });
tsPrinter.dumpToTs();
// tsPrinter.dumpToIR();
// tsPrinter.dumpToJson();

debugger;

// taint analysis
const creater = new DummyMainCreater(scene);
creater.createDummyMain();
let entry = creater.getDummyMain();

let ptaConfig = PointerAnalysisConfig.create(1, "./out", true, true, true);
let pta: PointerAnalysis | undefined = PointerAnalysis.pointerAnalysisForWholeProject(scene, ptaConfig);
// let pta = undefined

const problem = new TaintAnalysisChecker([...entry.getCfg()!.getBlocks()][0].getStmts()[entry.getParameters().length], entry, pta);
problem.addSinksFromJson("tests/resources/hapflow/sink_gpt4.jsonl");
problem.addSourcesFromJson("tests/resources/hapflow/source_gpt4.jsonl");
const solver = new TaintAnalysisSolver(problem, scene, pta);
solver.solve();
const o = problem.getOutcome()
console.log('====== Taint Analysis Done ======');
debugger;