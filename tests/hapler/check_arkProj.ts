import { AbcProj } from '../../src/hapler/model/abc/AbcProj';
import * as path from 'path';
import { AbcBuilder } from '../../src/hapler/builder/abc/AbcBuilder';
import { MirBuilder } from '../../src/hapler/builder/mir/MirBuilder';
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

// // D:/File/Research/Abc2ArkIR/applications_app_samples/code/SuperFeature/DistributedAppDev/ArkTSDistributedCalc
//  let abcProj: AbcProj = abcBuilder.build("./test/input/apps/app_Calc_Demo.json");

// // D:/File/Research/Abc2ArkIR/applications_app_samples/code/Solutions/Tools/ArkTSClock
// let abcProj: AbcProj = abcBuilder.build("./test/input/apps/app_Clock_Demo.json");

// // D:/File/Research/Abc2ArkIR/applications_app_samples/code/Solutions/InputMethod/KikaInput
// let abcProj: AbcProj = abcBuilder.build("./tests/hapler/input/apps/app_kikaInput.json");

// // D:/File/Research/Abc2ArkIR/applications_app_samples/code/SuperFeature/DistributedAppDev/ArkTSDistributedMusicPlayer
// let abcProj: AbcProj = abcBuilder.build("./test/input/apps/app_Music_Demo.json");

// let abcProj: AbcProj = abcBuilder.build("./test/input/apps/app_AudioPicker.json");
// let abcProj: AbcProj = abcBuilder.build("./test/input/apps/app_SettingsData.json");
// let abcProj: AbcProj = abcBuilder.build("./test/input/apps/app_ScreenShot.json");
// let abcProj: AbcProj = abcBuilder.build("./test/input/apps/app_MobileDataSettings.json");
// let abcProj: AbcProj = abcBuilder.build("./test/input/apps/app_SystemUI.json");
// let abcProj: AbcProj = abcBuilder.build("./test/input/apps/app_SecurityPrivacyCenter.json");
// let abcProj: AbcProj = abcBuilder.build("./test/input/apps/app_SystemUI-VolumePanel.json");
// let abcProj: AbcProj = abcBuilder.build("./test/input/apps/app_SystemUI-NavigationBar.json");
// let abcProj: AbcProj = abcBuilder.build("./test/input/apps/app_SystemUI-SystemDialog.json");

let abcProj: AbcProj = abcBuilder.build("./tests/hapler/input/demos/demo_branch_loop.json");

let mirBuilder: MirBuilder = new MirBuilder(abcProj);
// mirBuilder.build();
let mirProj: MirProj = mirBuilder.build();
// let arkModules = mirBuilder.buildTest("com.example.myapplication.entry.ets.case.branch_loop.test:(any,any,any,any)");
// let arkModules = mirBuilder.buildTest("com.example.myapplication.entry.ets.case.class_complex.func_main_0:(any,any,any)");

let pass = new Mir2Text();
let insts = pass.run(mirProj.mirModules[0].entry);
for (let inst of insts) {
    console.log(inst);
}

// let mirModuleBuilder : MirModuleBuilder = new MirModuleBuilder(arkProj);
// let arkModules : ArkModule[] = mirModuleBuilder.build();

let arkBuilder: ArkBuilder = new ArkBuilder();
let scene: Scene = arkBuilder.fromProject(mirProj);

let printer = new ScenePrinter(scene, 'output_dot', { noMethodBody: false, pureTs: true });
// printer.dumpToTs();
printer.dumpToDot();

// for (let f of scene.getFiles()) {
//     printer.printer.dumpToTs(f, path.join('output_ts', f.getName() + '.ts'));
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
