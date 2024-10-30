import { ArkFlags } from "./ArkFlags";
import { ArkOp } from "./ArkOp";

export class AbcLit {
    name: string;
    method: string;
    method_affiliate: number;
    id: number;

    constructor(str: string, method: string, method_affiliate: number, id: number) {
        this.name = str;
        this.method = method;
        this.method_affiliate = method_affiliate;
        this.id = id;
    }
}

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

    getStr(index: number): string {
        // todo: strip \"\"
        return this.ids[index];
    }

    getLitArray(): AbcLit[] {
        // "{ 4 [ string:\"greet\", method:greet, method_affiliate:0, i32:1, ]}"

        // todo: parse string
        return [];
    }

    hasFlag(flagToCheck: ArkFlags): boolean {
        return (this.flag & flagToCheck) !== 0;
    }
}