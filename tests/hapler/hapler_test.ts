import { AbcProj } from '../../src/hapler/model/abc/AbcProj';
import { AbcBuilder } from '../../src/hapler/builder/abc/AbcBuilder';
import { AbcDotBuilder } from '../../src/hapler/builder/abc/AbcDotBuilder';
import { MirBuilder } from '../../src/hapler/builder/mir/MirBuilder';
import { MirDotBuilder } from '../../src/hapler/builder/mir/MirDotBuilder';
import Logger, { LOG_LEVEL, LOG_MODULE_TYPE } from '../../src/utils/logger';
import { ArkBuilder } from '../../src/hapler/builder/arkir/ArkBuilder';
import { MirProj } from '../../src/hapler/model/mir/MirProj';
import { Scene } from '../../src/Scene';
import { ScenePrinter } from '../../src/save/PrinterBuilder';
import {
    SceneValidator,
} from '../../src/pass/validators/SceneValidator';
import { SceneConfig } from '../../src';
import * as fs from 'fs';

const logPath = 'out/log/Hapler.log';
Logger.configure(logPath, LOG_LEVEL.INFO, LOG_LEVEL.INFO);
const logger = Logger.getLogger(LOG_MODULE_TYPE.HAPLER, 'HaplerTest');

let outputDir = 'out/demo';

// build AbcProj
let abcBuilder: AbcBuilder = new AbcBuilder();
let abcProj: AbcProj = abcBuilder.build(
    "tests/hapler/input/abcDumped/demo/codes",
    "tests/hapler/input/abcDumped/demo/demo_detail_records.json",
    "tests/hapler/input/abcDumped/demo/demo_detail_literal.json"
);

// build abcDot
let abcDotBuilder = new AbcDotBuilder();
abcDotBuilder.build(abcProj, `${outputDir}/abcdot`);

// build MirProj
let mirBuilder: MirBuilder = new MirBuilder(abcProj);
let mirProj: MirProj = mirBuilder.build();

// build mirDot
let mirDotBuilder = new MirDotBuilder();
mirDotBuilder.build(mirProj, `${outputDir}/mirdot`);

// build Scene
let arkBuilder: ArkBuilder = new ArkBuilder(mirProj);
let scene: Scene = arkBuilder.build();

// infer type
let defaultConfigFile = "./config/arkanalyzer.json"
let defaultConfig = JSON.parse(fs.readFileSync(defaultConfigFile, 'utf8'));
let sceneConfig: SceneConfig = new SceneConfig(defaultConfig);
sceneConfig.buildFromJson("./tests/resources/hapler/HaplerTest.json")
scene.buildBasicInfo(sceneConfig);
scene.inferTypes();

// validate scene
let mgr = new SceneValidator();
let summary = mgr.validate(scene);
logger.info('summary', scene.getProjectName());
summary.dump2log();

// build arkDot
let arkDotPrinter = new ScenePrinter(scene, `${outputDir}/arkdot`, { noMethodBody: false, pureTs: true });
arkDotPrinter.dumpToDot();

// build ts
// let tsPrinter = new ScenePrinter(scene, `${outputDir}/ts`, { noMethodBody: false, pureTs: true });
// tsPrinter.dumpToTs();
// tsPrinter.dumpToIR();

debugger;
