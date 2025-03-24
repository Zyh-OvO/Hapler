import { Block, LexBlock } from "../../core/CFG";
import { AbcInst } from "./AbcInst";

export class AbcBlock implements LexBlock {
    label: string;
    insts: AbcInst[];
    lexUpdate_: number = 0;
    lexIndex_: number = 0;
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

    link(to: Block): void {
        if (!(to instanceof AbcBlock)) {
            throw new Error("to is not an AbcBlock");
        }
        this.nexts.push(to);
        to.prevs.push(this);
    }

    get prevs(): AbcBlock[] {
        return this.prevs_;
    }
    set prevs(prevs: Block[]) {
        const allAreAbcBlock = prevs.every((item) => item instanceof AbcBlock);
        if (allAreAbcBlock) {
            this.prevs_ = prevs as AbcBlock[];
        } else {
            throw new Error("Not all elements in prevs are AbcBlock");
        }
    }
    get nexts(): AbcBlock[] {
        return this.nexts_;
    }
    set nexts(nexts: Block[]) {
        const allAreAbcBlock = nexts.every((item) => item instanceof AbcBlock);
        if (allAreAbcBlock) {
            this.nexts_ = nexts as AbcBlock[];
        } else {
            throw new Error("Not all elements in nexts are AbcBlock");
        }
    }

    get update(): number {
        return this.lexUpdate_;
    }
    get index(): number {
        return this.lexIndex_;
    }
    set index(index: number) {
        this.lexIndex_ = index;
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