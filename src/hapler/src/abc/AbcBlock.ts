import { AbcInst } from "./AbcInst";

export class AbcBlock{
    label: string;
    insts: AbcInst[];
    constructor(label: string){
        this.label = label;
        this.insts = [];
    }

    append(inst: AbcInst) {
        this.insts.push(inst);
    }
}