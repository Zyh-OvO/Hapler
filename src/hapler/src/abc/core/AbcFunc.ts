import { ArkInst } from "./AbcInst";

export class ArkMethod {
    name: string;
    sign: string;
    insts: ArkInst[];
    constructor(name: string,sign:string) {
        this.name = name;
        this.sign = sign;
        this.insts = [];
    }

    append(inst: ArkInst) {
        this.insts.push(inst);
    }
}