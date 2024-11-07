import { expect, test } from 'vitest'
import { MirCall, MirInstinct } from '../src/mir/Mir';
import { ArkInstinct } from '../src/mir/Ark';
import { AbcProj } from '../src/abc/AbcProj';
import { AbcBuilder } from '../src/builder/abc/AbcBuilder';
import { MirModuleBuilder } from '../src/builder/mir/MirBuilder';
import { Mir2Text } from '../src/pass/funcs/Mir2Text';
function sum(a: number, b: number) {
    return a + b;
}

test('test mir2text', () => {
    let abcBuilder: AbcBuilder = new AbcBuilder();
    let arkProj: AbcProj = abcBuilder.build("./test/demo_class_complex.json");

    let mirModuleBuilder: MirModuleBuilder = new MirModuleBuilder(arkProj);
    let arkModule = mirModuleBuilder.buildTest("com.example.myapplication.entry.ets.case.class_complex.func_main_0:(any,any,any)");
    console.log(arkModule);
    let entry = arkModule[0].entry;
    let pass = new Mir2Text();
    let insts = pass.run(entry);
    for(let inst of insts) {
        console.log(inst);
    }
})