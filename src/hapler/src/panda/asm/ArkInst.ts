import { ArkOp } from "./ArkOp";
export class ArkInst {
    op: ArkOp;
    imms: number[];
    regs: number[];
    ids: string[];

    constructor(op: ArkOp, imms: number[], regs: number[], ids: string[],) {
        this.op = op
        this.imms = imms;
        this.regs = regs;
        this.ids = ids;
    }
}