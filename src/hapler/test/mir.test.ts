import { expect, test } from 'vitest'
import { MirCall, MirInstinct } from '../src/model/mir/Mir';
import { MirInstinctOp } from '../src/model/mir/MirOp';
function sum(a: number, b: number) {
    return a + b;
}

test('test withDefs', () => {
    let ir = new MirInstinct(MirInstinctOp.IsFalse,[]);
    expect(ir.withDefs).toBe(true)
})

test('parse json', () => {
    let isFalse = new MirInstinct(MirInstinctOp.IsFalse,[]);
    // expect(isFalse.cmpUserNum(0).eq()).toBe(true)
    let add = new MirCall(isFalse, [isFalse, isFalse]);
    expect(isFalse.cmpUserNum(3).eq()).toBe(true);
    let add2 = new MirCall(isFalse, [add, add]);
    expect(add.cmpUserNum(2).eq()).toBe(true);
    expect(add2.cmpUserNum(0).eq()).toBe(true);
    expect(isFalse.cmpUserNum(4).eq()).toBe(true);
})