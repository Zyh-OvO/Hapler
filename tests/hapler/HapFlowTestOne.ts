import { DummyMainCreater, PointerAnalysisConfig, PointerAnalysis } from '../../src';
import { TaintAnalysisSolver } from '../../src/hapflow/TaintAnalysisSolver';
import { TaintAnalysisChecker } from '../../src/hapflow/TaintAnalysis';
import { SceneConfig } from '../../src/Config';
import { ScenePrinter } from '../../src/save/PrinterBuilder';
import { Scene } from '../../src/Scene';

// build config
const configPath = 'tests/resources/hapler/ArkTest.json';
const sceneConfig: SceneConfig = new SceneConfig();
sceneConfig.buildFromJson(configPath);

// build scene
const scene = new Scene();
scene.buildSceneFromProjectDir(sceneConfig);
scene.inferTypes();

let outputDir = 'out/arktest';
let printer = new ScenePrinter(scene, `${outputDir}/arkdot`, { noMethodBody: false, pureTs: true });
// printer.dumpToTs();
printer.dumpToDot();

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