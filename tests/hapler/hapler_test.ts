import { AbcProj } from '../../src/hapler/model/abc/AbcProj';
import path from 'path';
import fs from 'fs';
import { AbcBuilder } from '../../src/hapler/builder/abc/AbcBuilder';
import { AbcDotBuilder } from '../../src/hapler/builder/abc/DotBuilder';
import { MirBuilder } from '../../src/hapler/builder/mir/MirBuilder';
import { MirDotBuilder } from '../../src/hapler/builder/mir/DotBuilder';
// import Logger, { LOG_LEVEL, LOG_MODULE_TYPE } from '../../src/hapler/utils/logger';
import Logger, { LOG_LEVEL, LOG_MODULE_TYPE } from '../../src/utils/logger';
import { Mir2Text } from '../../src/hapler/pass/mir/funcs/Mir2Text';
import { ArkBuilder } from '../../src/hapler/builder/arkir/ArkBuilder';
import { MirProj } from '../../src/hapler/model/mir/MirProj';
import { Scene } from '../../src/Scene';
import { ScenePrinter } from '../../src/save/PrinterBuilder';
// import { scene2tree } from '../../evaluation/scene2tree';
// import { scene2tree } from '../../evaluation/scene2tree_2';

const logPath = 'out/ArkAnalyzer.log';
const logger = Logger.getLogger(LOG_MODULE_TYPE.TOOL, 'InferArrayTest');
Logger.configure(logPath, LOG_LEVEL.ERROR, LOG_LEVEL.ERROR);

let abcBuilder: AbcBuilder = new AbcBuilder();

let abcProj: AbcProj = abcBuilder.build("./tests/hapler/input/evaluation_apps/ArkTSClock.json");
// let abcProj: AbcProj = abcBuilder.build("./tests/hapler/input/evaluation_apps/ArkTSDistributedMusicPlayer.json");
// let abcProj: AbcProj = abcBuilder.build("./tests/hapler/input/evaluation_apps/CanvasComponent.json");
// let abcProj: AbcProj = abcBuilder.build("./tests/hapler/input/evaluation_apps/DistributedContacts.json");
// let abcProj: AbcProj = abcBuilder.build("./tests/hapler/input/evaluation_apps/KikaInput.json");
// let abcProj: AbcProj = abcBuilder.build("./tests/hapler/input/evaluation_apps/OxHornCampus.json");
// let abcProj: AbcProj = abcBuilder.build("./tests/hapler/input/evaluation_apps/Swiper.json");
// let abcProj: AbcProj = abcBuilder.build("./tests/hapler/input/evaluation_apps/VideoPlayer.json");
// let abcProj: AbcProj = abcBuilder.build("./tests/hapler/input/demos/demo_all2.json");
// let abcProj: AbcProj = abcBuilder.build("./tests/hapler/input/demos/demo_new_async2.json");

let outputDir = 'output/ArkTSClock';

// build abcDot
let abcDotBuilder = new AbcDotBuilder();
// abcDotBuilder.build(abcProj, `${outputDir}/abcdot`);

let mirBuilder: MirBuilder = new MirBuilder(abcProj);
let mirProj: MirProj = mirBuilder.build();

// build mirDot
let mirDotBuilder = new MirDotBuilder();
// mirDotBuilder.build(mirProj, `${outputDir}/mirdot`);

let arkBuilder: ArkBuilder = new ArkBuilder(mirProj);
let scene: Scene = arkBuilder.build();

let arkDotPrinter = new ScenePrinter(scene, `${outputDir}/arkdot`, { noMethodBody: false, pureTs: true });
// arkDotPrinter.dumpToDot();

// build ts
let tsPrinter = new ScenePrinter(scene, `${outputDir}/ts`, { noMethodBody: false, pureTs: true });
tsPrinter.dumpToTs();
// tsPrinter.dumpToIR();
// tsPrinter.dumpToJson();

debugger;
