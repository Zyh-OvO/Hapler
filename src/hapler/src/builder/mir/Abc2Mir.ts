import { get } from "http";
import { AbcFunc } from "../../abc/AbcFunc";
import { AbcProj } from "../../abc/AbcProj";
import { ArkOp } from "../../abc/ArkOp";
import { Unit } from "../../core/Unit";
import { ArkBin } from "../../mir/Ark";
import { ArkBlock } from "../../mir/ArkBlock";
import { ArkFunc } from "../../mir/ArkFunc";
import { MirBin, MirCopy, MirLexVar, MirNone, MirNum, MirReg, MirStr } from "../../mir/Mir";
import { DebugAsserts } from "../../utils/DebugAsserts";
import { LexStack } from "./LexStack";
import { todo } from "node:test";

// ark vm regs:
// acc regs para
class BlockRegs {
    regs: Unit[];
    regNum: number;
    paraNum: number;
    constructor(reg: number, para: number) {
        this.regs = [];
        this.regNum = reg;
        this.paraNum = para;
    }

    get acc(): Unit {
        return this.regs[0];
    }
    set acc(value: Unit) {
        this.regs[0] = value;
    }

    setArg(index: number, value: Unit) {
        this.regs[1 + this.regNum + index] = value;
    }
    setReg(index: number, value: Unit) {
        this.regs[1 + index] = value;
    }

    getArg(index: number): Unit {
        return this.getOrInit(1 + this.regNum + index)
    }

    getReg(index: number): Unit {
        return this.getOrInit(1 + index)
    }

    getOrInit(index: number): Unit {
        if (!this.regs[index]) {
            this.regs[index] = new MirReg(index);
        }
        return this.regs[index]
    }
}

export class Abc2Mir {
    arkProj: AbcProj;
    lexStack: LexStack;
    lexVarCounter: number;
    constructor(arkProj: AbcProj) {
        this.arkProj = arkProj;
        this.lexStack = new LexStack();
        this.lexVarCounter = 0;
    }

    nextLexVar() {
        let name = `$e${this.lexVarCounter}`;
        this.lexVarCounter++;
        return new MirLexVar(name);
    }

    fromFunc(func: AbcFunc, defIndex: number): ArkFunc {
        let arkFunc = new ArkFunc();
        for (let block of func.blocks) {
            let currentIndex = defIndex + block.index;
            let regs = new BlockRegs(func.regNum, func.paraNum);
            let arkBlock = new ArkBlock();
            for (let inst of block.insts) {
                switch (inst.op) {
                    case ArkOp.NEWLEXENV:
                    case ArkOp.NEWLEXENVWITHNAME: {
                        // num of slots in lexenv
                        let num = inst.imms[0];
                        this.lexStack.addEnv(func.id, num);
                        currentIndex += 1;
                        // acc?
                        break;
                    }
                    case ArkOp.MOV: {
                        let to = inst.regs[0];
                        let from = inst.regs[1];
                        let freg = regs.getReg(from);
                        regs.setReg(to, freg);
                        break;
                    }
                    case ArkOp.LDA: {
                        let reg = inst.regs[0];
                        let val = regs.getReg(reg);
                        regs.acc = val;
                        break;
                    }
                    case ArkOp.LDAI: {
                        let val = inst.imms[0];
                        regs.acc = new MirNum(val);
                        break;
                    }
                    case ArkOp.LDUNDEFINED: {
                        // todo: define undefined
                        regs.acc = MirNone.undefined;
                        break;
                    }
                    case ArkOp.LDA_STR: {
                        let strId = inst.ids[0];
                        // todo: id2str
                        let str = "";
                        regs.acc = new MirStr(str);
                        break;
                    }
                    case ArkOp.LDOBJBYNAME: {
                        let obj = regs.acc;
                        let strId = inst.ids[0];
                        let str = "";
                        // todo: id2str str2prop
                        regs.acc = MirNone.undefined;
                        break;
                    }
                    case ArkOp.LDLEXVAR: {
                        let level = inst.imms[0];
                        let slot = inst.imms[1];
                        let env = this.lexStack.getTop(level)
                        let val = env.getSlot(slot);
                        regs.acc = val;
                        break;
                    }
                    case ArkOp.TRYLDGLOBALBYNAME: {
                        let strId = inst.ids[0];
                        let str = "";
                        //todo: id2str str2global
                        break;
                    }
                    case ArkOp.STA: {
                        let reg = inst.regs[0];
                        let val = regs.acc;
                        regs.setReg(reg, val);
                        break;
                    }
                    case ArkOp.STLEXVAR: {
                        let acc = regs.acc;
                        let level = inst.imms[0];
                        let slot = inst.imms[1];
                        let env = this.lexStack.getTop(level)
                        let val = env.getSlot(slot);
                        arkBlock.push(new MirCopy(val, acc));
                        break;
                    }
                    case ArkOp.STMODULEVAR: {
                        let val = regs.acc;
                        let slot = inst.imms[0];
                        // todo: module var
                        break;
                    }
                    case ArkOp.ADD2: {
                        let acc = regs.acc;
                        let val = regs.getReg(inst.regs[0]);
                        let add = new MirBin(ArkBin.Add, acc, val);
                        arkBlock.push(add);
                        regs.acc = add;
                        break;
                    }
                    case ArkOp.LESS: {
                        let acc = regs.acc;
                        let val = regs.getReg(inst.regs[0]);
                        acc = new MirBin(ArkBin.Less, val, acc);
                        arkBlock.push(acc);
                        regs.acc = acc;
                        break;
                    }
                    case ArkOp.GREATER: {
                        let acc = regs.acc;
                        let val = regs.getReg(inst.regs[0]);
                        acc = new MirBin(ArkBin.Less, val, acc);
                        arkBlock.push(acc);
                        regs.acc = acc;
                        break;
                    }
                    case ArkOp.ISFALSE: {
                        let acc = regs.acc;
                        // todo: define false
                        break;
                    }
                    case ArkOp.INC: {
                        let acc = regs.acc;
                        let mir = new MirBin(ArkBin.Add, acc, new MirNum(1));
                        arkBlock.push(mir);
                        regs.acc = mir;
                        break;
                    }
                    case ArkOp.TONUMERIC: {
                        // todo: to numeric
                        break;
                    }
                    case ArkOp.JMP: {
                        let target = inst.imms[0];
                        
                        break;
                    }
                    case ArkOp.JNEZ: {

                        break;
                    }
                    case ArkOp.DEFINEMETHOD: {
                        let id = inst.ids[0];
                        let sub = this.arkProj.findFunc(id)!;
                        let subFunc = this.fromFunc(sub, currentIndex);
                        break;
                    }
                    case ArkOp.DEFINEFUNC: {
                        let id = inst.ids[0];
                        let sub = this.arkProj.findFunc(id)!;
                        let subFunc = this.fromFunc(sub, currentIndex);
                        // todo: define func
                        break;
                    }
                    case ArkOp.CALLTHIS0: {

                        break;
                    }
                    case ArkOp.CALLTHIS1: {

                        break;
                    }
                    case ArkOp.THROW_UNDEFINEDIFHOLEWITHNAME: {

                        break;
                    }
                    case ArkOp.RETURNUNDEFINED: {

                        break;
                    }
                    default: {
                        DebugAsserts.assert(true, `unimplement ${inst}`)
                    }
                }
            }
            // link blocks
        }
        // reach def, mirreg -> phi -> copy
        return arkFunc
    }

    fromModule(name: string) {
        let entry = this.arkProj.findFunc(name)!;
        this.fromFunc(entry, 0);
    }
}