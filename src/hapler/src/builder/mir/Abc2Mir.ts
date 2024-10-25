import { AbcFunc } from "../../abc/AbcFunc";
import { AbcProj } from "../../abc/AbcProj";
import { ArkOp } from "../../abc/ArkOp";
import { Unit } from "../../core/Unit";
import { ArkBin } from "../../mir/Ark";
import { ArkBlock } from "../../mir/ArkBlock";
import { ArkFunc } from "../../mir/ArkFunc";
import { MirBin, MirCopy, MirLexVar, MirReg } from "../../mir/Mir";
import { DebugAsserts } from "../../utils/DebugAsserts";
import { LexStack } from "./LexStack";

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
                    case ArkOp.NEWLEXENV: {
                        // num of slots in lexenv
                        let num = inst.imms[0];
                        this.lexStack.addEnv(func.id, num);
                        currentIndex += 1;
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
                    case ArkOp.MOV: {
                        let to = inst.regs[0];
                        let from = inst.regs[1];
                        let freg = regs.getReg(from);
                        regs.setReg(to, freg);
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
                    case ArkOp.ADD2: {
                        let acc = regs.acc;
                        let val = regs.getReg(inst.regs[0]);
                        let add = new MirBin(ArkBin.Add, acc, val);
                        arkBlock.push(add);
                        regs.acc = add;
                        break;
                    }
                    case ArkOp.DEFINEMETHOD: {
                        let id = inst.ids[0];
                        let sub = this.arkProj.findFunc(id)!;
                        let subFunc = this.fromFunc(sub, currentIndex);
                        break;
                    }
                    default:{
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