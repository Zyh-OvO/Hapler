import { Block, LexBlock } from "../../core/CFG";
import { AbcInst } from "./AbcInst";

export class AbcBlock implements LexBlock {
    label: string;
    insts: AbcInst[];
    lexUpdate_: number = 0;
    private prevs_: AbcBlock[];
    private nexts_: AbcBlock[];

    constructor(label: string) {
        this.label = label;
        this.insts = [];
        this.prevs_ = [];
        this.nexts_ = [];
    }

    set lexUpdate(value: number) {
        this.lexUpdate_ = value
    }

    link(to: AbcBlock): void {
        this.nexts.push(to);
        to.prevs.push(this);
    }

    get prevs(): AbcBlock[] {
        return this.prevs_;
    }
    set prevs(prevs: AbcBlock[]) {
        this.prevs_ = prevs;
    }
    get nexts(): AbcBlock[] {
        return this.nexts_;
    }
    set nexts(nexts: AbcBlock[]) {
        this.nexts_ = nexts;
    }

    get update(): number {
        return this.lexUpdate_;
    }

    append(inst: AbcInst) {
        this.insts.push(inst);
    }

    last(): AbcInst | undefined {
        if (this.insts.length === 0) {
            return undefined;
        }
        return this.insts[this.insts.length - 1]
    }

    isLinkTo(block: AbcBlock): boolean {
        return this.nexts.includes(block);
    }
}