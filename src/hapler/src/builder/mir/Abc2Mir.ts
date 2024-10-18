import { AbcProj } from "../../abc/AbcProj";
import { ArkOp } from "../../abc/ArkOp";
import { Unit } from "../../core/Unit";
import { ArkBin } from "../../mir/Ark";
import { MirBin } from "../../mir/Mir";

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
    setArg(index: number, value: Unit) { }
    setReg(index: number, value: Unit) {
        this.regs[1 + index] = value;
    }

    getArg(index: number): Unit {
        return this.regs[1 + this.regNum + index]
    }

    getReg(index: number): Unit {
        return this.regs[1 + index]
    }
}

export class Abc2Mir {
    arkProj: AbcProj;
    constructor(arkProj: AbcProj) {
        this.arkProj = arkProj;
    }

    fromModule(name: string) {
        let entry = this.arkProj.findFunc(name)!;
        for (let block of entry.blocks) {
            let regs = new BlockRegs(entry.regNum,entry.paraNum);
            for (let inst of block.insts) {
                switch (inst.op) {
                    case ArkOp.ADD2: {
                        let acc = regs.acc;
                        let val = regs.getReg(inst.regs[0]);
                        acc = new MirBin(ArkBin.Add,acc,val);
                        regs.acc = acc;
                    }
                }
            }
        }
    }
}