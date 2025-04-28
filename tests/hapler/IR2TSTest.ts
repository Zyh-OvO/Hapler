import { AbcProj } from '../../src/hapler/model/abc/AbcProj';
import * as path from 'path';
import { AbcBuilder } from '../../src/hapler/builder/abc/AbcBuilder';
import { AbcDotBuilder } from '../../src/hapler/builder/abc/DotBuilder';
import { MirBuilder } from '../../src/hapler/builder/mir/MirBuilder';
import { MirDotBuilder } from '../../src/hapler/builder/mir/DotBuilder';
import Logger, { LOG_LEVEL, LOG_MODULE_TYPE } from '../../src/hapler/utils/logger';
import { Mir2Text } from '../../src/hapler/pass/mir/funcs/Mir2Text';
import { ArkBuilder } from '../../src/hapler/builder/arkir/ArkBuilder';
import { MirProj } from '../../src/hapler/model/mir/MirProj';
import { Scene } from '../../src/Scene';
import { ScenePrinter } from '../../src/save/PrinterBuilder';

const logPath = 'targets/log/Abc2ArkIR.log';
const logger = Logger.getLogger(LOG_MODULE_TYPE.ABC2ARKIR, 'Abc2ArkIRTest');
Logger.configure(logPath, LOG_LEVEL.DEBUG, LOG_LEVEL.DEBUG);


let abcBuilder: AbcBuilder = new AbcBuilder();

// let abcProj: AbcProj = abcBuilder.build("./tests/hapler/input/apps/app_Calc_Demo.json");
// let abcProj: AbcProj = abcBuilder.build("./tests/hapler/input/apps/app_Clock_Demo.json");
// let abcProj: AbcProj = abcBuilder.build("./tests/hapler/input/apps/app_kikaInput.json");
// let abcProj: AbcProj = abcBuilder.build("./tests/hapler/input/apps/app_Music_Demo.json");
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
let abcProj: AbcProj = abcBuilder.build("./tests/hapler/input/apps/app_oh-bill.json");
let outputDir = 'output/app_oh-bill';

let abcDotBuilder = new AbcDotBuilder();
abcDotBuilder.build(abcProj, `${outputDir}/abcdot`);

let mirBuilder: MirBuilder = new MirBuilder(abcProj);
// mirBuilder.build();
let mirProj: MirProj = mirBuilder.build();
let mirDotBuilder = new MirDotBuilder();
mirDotBuilder.build(mirProj, `${outputDir}/mirdot`);

let arkBuilder: ArkBuilder = new ArkBuilder(mirProj);
let scene: Scene = arkBuilder.build();

let arkDotPrinter = new ScenePrinter(scene, `${outputDir}/arkdot`, { noMethodBody: false, pureTs: true });
arkDotPrinter.dumpToDot();

let tsPrinter = new ScenePrinter(scene, `${outputDir}/ts`, { noMethodBody: false, pureTs: true });
tsPrinter.dumpToTs();

// for (let f of scene.getFiles()) {
//     // if (f.getName().includes("loop")) {
//     printer.printer.dumpToTs(f, path.join(`${outputDir}/ts`, f.getName() + '.ts'));
//     // }
// }

debugger;

for (let arkfile of scene.getFiles()) {
    console.log("ArkFile:" + arkfile.getFileSignature().toString());
    for (let arkclass of arkfile.getClasses()) {
        console.log("ArkClass:" + arkclass.getSignature().toString());
        for (let arkMethod of arkclass.getMethods()) {
            console.log("ArkMethod:" + arkMethod.getSignature().toString());
            // let body = arkMethod.getBody();
            // if (body) {
            //     for (let block of body.getCfg().getBlocks()) {
            //         console.log("Block:");
            //         console.log(block.toString());
            //     }
            // }
        }
    }
    let defaultClass = arkfile.getDefaultClass();
    console.log("DefaultClass:" + defaultClass.getSignature().toString());
    for (let arkMethod of defaultClass.getMethods()) {
        console.log("ArkMethod:" + arkMethod.getSignature().toString());
        // let body = arkMethod.getBody();
        // if (body) {
        //     for (let block of body.getCfg().getBlocks()) {
        //         console.log("Block:");
        //         console.log(block.toString());
        //     }
        // }
    }
}

debugger;
