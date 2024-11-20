import { AbcProj } from '../src/model/abc/AbcProj';
import { JsonParser } from '../src/builder/abc/JsonParser';
import { AbcBuilder } from '../src/builder/abc/AbcBuilder';
import { MirModuleBuilder } from '../src/builder/mir/MirBuilder';
import Logger, { LOG_LEVEL, LOG_MODULE_TYPE } from '../src/utils/logger';
import { Mir2Text } from '../src/pass/mir/funcs/Mir2Text';
import { MirModule } from '../src/model/mir/MirModule';
import { ArkBuilder } from '../src/builder/arkir/ArkBuilder';
import { Scene } from '../src/model/arkir/Scene';

const logPath = 'targets/log/Abc2ArkIR.log';
const logger = Logger.getLogger(LOG_MODULE_TYPE.ABC2ARKIR, 'Abc2ArkIRTest');
Logger.configure(logPath, LOG_LEVEL.DEBUG, LOG_LEVEL.DEBUG);


let abcBuilder : AbcBuilder = new AbcBuilder();
let arkProj : AbcProj = abcBuilder.build("./test/demo_class_complex.json");

let mirModuleBuilder : MirModuleBuilder = new MirModuleBuilder(arkProj);
let arkModules = mirModuleBuilder.buildTest("com.example.myapplication.entry.ets.case.class_complex.func_main_0:(any,any,any)");

let pass = new Mir2Text();
let insts = pass.run(arkModules.mirModules[0].entry);
for (let inst of insts) {
    console.log(inst);
}

// let mirModuleBuilder : MirModuleBuilder = new MirModuleBuilder(arkProj);
// let arkModules : ArkModule[] = mirModuleBuilder.build();

let arkBuilder: ArkBuilder = new ArkBuilder(arkModules);
let scene: Scene = arkBuilder.build();

debugger;