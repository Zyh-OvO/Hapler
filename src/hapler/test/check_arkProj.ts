import { AbcProj } from '../src/abc/AbcProj';
import { JsonParser } from '../src/builder/abc/JsonParser';
import { AbcBuilder } from '../src/builder/abc/AbcBuilder';
import { MirModuleBuilder } from '../src/builder/mir/MirBuilder';

let abcBuilder : AbcBuilder = new AbcBuilder();
let arkProj : AbcProj = abcBuilder.build("./test/demo_branch_loop.json");

let mirModuleBuilder : MirModuleBuilder = new MirModuleBuilder(arkProj);
mirModuleBuilder.build();
debugger;