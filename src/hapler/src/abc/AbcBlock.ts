import { ArkInst } from "./AbcInst";

export class AbcBlock{
    label: string;
    insts: ArkInst[];
    constructor(label: string){
        this.label = label;
        this.insts = [];
    }

    append(inst: ArkInst) {
        this.insts.push(inst);
    }
}