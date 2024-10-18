import { expect, test } from 'vitest'
import { MirCall, MirInstinct } from '../src/mir/Mir';
function sum(a: number, b: number) {
    return a + b;
}

test('test withDefs', () => {
    let ir = new MirInstinct("");
    expect(ir.withDefs).toBe(false)
})

test('parse json', () => {
    let ir = new MirInstinct("");
    expect(ir.cmpUserNum(0).gt()).toBe(true)
    let add = new MirCall([ir,ir]);
    expect(add.cmpUserNum(1).lt()).toBe(true)
    let add2 = new MirCall([add,add]);
    expect(add.cmpUserNum(2).eq()).toBe(true)
})