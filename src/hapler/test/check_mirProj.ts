import { AbcBuilder } from "../src/builder/abc/AbcBuilder";
import { MirBuilder } from "../src/builder/mir/MirBuilder";
import { AbcProj } from "../src/model/abc/AbcProj";
import { MirProj } from "../src/model/mir/MirProj";
import { MirFuncPassMgr } from "../src/pass/mir/FuncPass";
import { BlockNaming } from "../src/pass/mir/funcs/BlockNaming";
import { CheckRegExist } from "../src/pass/mir/funcs/CheckRegExist";
import { ClassDefine } from "../src/pass/mir/funcs/ClassDefine";
import { LocalNaming } from "../src/pass/mir/funcs/LocalNaming";
import { Mir2Text } from "../src/pass/mir/funcs/Mir2Text";
import { PhiElimination } from "../src/pass/mir/funcs/PhiElimination";
import { ReachDef } from "../src/pass/mir/funcs/ReachDef";
import Logger, { LOG_LEVEL, LOG_MODULE_TYPE } from '../src/utils/logger';

const logPath = 'targets/log/Abc2MirTest.log';
Logger.configure(logPath, LOG_LEVEL.DEBUG, LOG_LEVEL.DEBUG);

let abcBuilder: AbcBuilder = new AbcBuilder();

let abcProj: AbcProj = abcBuilder.build("./test/input/apps/app_AudioPicker.json");
// let abcProj: AbcProj = abcBuilder.build("./test/input/apps/app_Calc_Demo.json");
// let abcProj: AbcProj = abcBuilder.build("./test/input/apps/app_Clock_Demo.json");
// let abcProj: AbcProj = abcBuilder.build("./test/input/apps/app_kikaInput.json");
// let abcProj: AbcProj = abcBuilder.build("./test/input/apps/app_MobileDataSettings.json");
// let abcProj: AbcProj = abcBuilder.build("./test/input/apps/app_Music_Demo.json");
// let abcProj: AbcProj = abcBuilder.build("./test/input/apps/app_ScreenShot.json");
// let abcProj: AbcProj = abcBuilder.build("./test/input/apps/app_SecurityPrivacyCenter.json");
// let abcProj: AbcProj = abcBuilder.build("./test/input/apps/app_SettingsData.json");
// let abcProj: AbcProj = abcBuilder.build("./test/input/apps/app_SystemUI-NavigationBar.json");
// let abcProj: AbcProj = abcBuilder.build("./test/input/apps/app_SystemUI-SystemDialog.json");
// let abcProj: AbcProj = abcBuilder.build("./test/input/apps/app_SystemUI-VolumePanel.json");
// let abcProj: AbcProj = abcBuilder.build("./test/input/apps/app_SystemUI.json");


let mirBuilder: MirBuilder = new MirBuilder(abcProj);
let mgr = new MirFuncPassMgr([
    // // run reg pass
    // // reach def, mirreg -> phi -> copy
    // Mir2Text,
    ReachDef,
    Mir2Text,
    PhiElimination,
    CheckRegExist,
    // ClassDefine,
    // BlockNaming,
    // LocalNaming,
    // // general pass
    // ClassDefine,
]);

// let mirProj: MirProj = mirBuilder.buildTest("com.example.myapplication.entry.ets.case.class_complex", mgr);
let mirProj: MirProj = mirBuilder.build();