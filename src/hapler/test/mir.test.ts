import { expect, test } from 'vitest'
import { MirCall, MirInstinct } from '../src/model/mir/Mir';
import { MirInstinctOp } from '../src/model/mir/MirOp';
import Logger, { LOG_LEVEL, LOG_MODULE_TYPE } from '../src/utils/logger';
const logPath = 'targets/log/Abc2ArkIR.log';
const logger = Logger.getLogger(LOG_MODULE_TYPE.ABC2ARKIR, 'Abc2ArkIRTest');
Logger.configure(logPath, LOG_LEVEL.DEBUG, LOG_LEVEL.DEBUG);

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