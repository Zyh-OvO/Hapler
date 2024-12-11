import { AbcBuilder } from "../src/builder/abc/AbcBuilder";
import { MirBuilder } from "../src/builder/mir/MirBuilder";
import { AbcProj } from "../src/model/abc/AbcProj";
import { MirFuncPassMgr } from "../src/pass/mir/FuncPass";
import { BlockNaming } from "../src/pass/mir/funcs/BlockNaming";
import { ClassDefine } from "../src/pass/mir/funcs/ClassDefine";
import { LocalNaming } from "../src/pass/mir/funcs/LocalNaming";
import { Mir2Text } from "../src/pass/mir/funcs/Mir2Text";
import { PhiElimination } from "../src/pass/mir/funcs/PhiElimination";
import { ReachDef } from "../src/pass/mir/funcs/ReachDef";

let abcBuilder: AbcBuilder = new AbcBuilder();
let arkProj: AbcProj = abcBuilder.build("./test/demo_class_complex.json");

let mirModuleBuilder: MirBuilder = new MirBuilder(arkProj);
let mgr = new MirFuncPassMgr([
    // // run reg pass
    // // reach def, mirreg -> phi -> copy
    Mir2Text,
    ReachDef,
    Mir2Text,
    // PhiElimination,
    // CheckRegs,
    // ClassDefine,
    // BlockNaming,
    // LocalNaming,
    // // general pass
    // ClassDefine,
]);
let arkModule = mirModuleBuilder.buildTest("com.example.myapplication.entry.ets.case.class_complex", mgr);
let entry = arkModule.mirModules[0].entry;
let pass = new Mir2Text();
let insts = pass.run(entry);
for (let inst of insts) {
    console.log(inst);
}