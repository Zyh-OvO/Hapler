import { ArkFlags } from "./ArkFlags";
import { ArkOp } from "./ArkOp";
export class AbcInst {
    op: ArkOp;
    imms: number[];
    regs: number[];
    ids: string[];
    flag: number;

    constructor(op: ArkOp, imms: number[], regs: number[], ids: string[], flag: number) {
        this.op = op
        this.imms = imms;
        this.regs = regs;
        this.ids = ids;
        this.flag = flag;
    }

    getStr(index:number):string{
        // todo: strip \"\"
        return this.ids[index];
    }

    hasFlag(flagToCheck: ArkFlags): boolean {
        return (this.flag & flagToCheck) !== 0;
    }
}