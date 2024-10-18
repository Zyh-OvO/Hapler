import { AbcInst } from "./AbcInst";

export class AbcBlock implements LexBlock {
    label: string;
    insts: AbcInst[];
    lexUpdate_: number = 0;
    constructor(label: string) {
        this.label = label;
        this.insts = [];
    }

    set lexUpdate(value: number) {
        this.lexUpdate_ = value
    }

    link(to: Block): void {
        throw new Error("Method not implemented.");
    }

    get update(): number {
        throw new Error("Method not implemented.");
    }
    get index(): number {
        throw new Error("Method not implemented.");
    }
    set index(index: number) {
        throw new Error("Method not implemented.");
    }
    get prevs(): Block[] {
        throw new Error("Method not implemented.");
    }
    set prevs(prevs: Block[]) {
        throw new Error("Method not implemented.");
    }
    get nexts(): Block[] {
        throw new Error("Method not implemented.");
    }
    set nexts(nexts: Block[]) {
        throw new Error("Method not implemented.");
    }

    append(inst: AbcInst) {
        this.insts.push(inst);
    }

    last(): AbcInst {
        return this.insts[this.insts.length - 1]
    }
}