import { AbcBuilder } from "../src/builder/abc/AbcBuilder";
import { MirModuleBuilder } from "../src/builder/mir/MirBuilder";
import { AbcProj } from "../src/model/abc/AbcProj";
import { Cfg2Dot } from "../src/pass/abc/Cfg2Dot";
import { Mir2Text } from "../src/pass/mir/funcs/Mir2Text";

let abcBuilder: AbcBuilder = new AbcBuilder();
let arkProj: AbcProj = abcBuilder.build("./test/demo_branch_loop.json");

let mirModuleBuilder: MirModuleBuilder = new MirModuleBuilder(arkProj);
let arkModule = mirModuleBuilder.buildTest("com.example.myapplication.entry.ets.case.branch_loop.test:(any,any,any,any)");
console.log(arkModule);
let entry = arkModule[0].entry;
let pass = new Mir2Text();
let insts = pass.run(entry);
for (let inst of insts) {
    console.log(inst);
}