import { CFG, Trap } from "../../core/CFG";
import { MirBlock as MirBlock } from "./MirBlock";
import { MirContext, MirLabel, MirValue } from "./Mir";
import { MirClass } from "./MirClass";
import { MirContextSymbol } from "./MirOp";

export class MirBody implements CFG<MirBlock> {
    private blocks_: MirBlock[];

    constructor() {
        this.blocks_ = [];
    }

    get entry(): MirBlock {
        return this.blockOf("entry");
    }
    get exit(): MirBlock {
        return this.blockOf("exit");
    }
    get blocks(): MirBlock[] {
        return this.blocks_;
    }
    set blocks(blocks: MirBlock[]) {
        this.blocks_ = blocks;
    }
    get traps(): Trap<MirBlock>[] {
        throw new Error("Method not implemented.");
    }

    push(block: MirBlock) {
        this.blocks_.push(block);
    }

    blockOf(label: string): MirBlock {
        return this.blocks_.find((v) => v.label === label)!;
    }
}

export class MirFunc {
    private id_: number = 0;
    args: MirValue[] = [];
    parent?: MirFunc;
    name: string;
    body: MirBody;
    // defined classes in func
    classes: MirClass[] = [];
    // defined functions in func
    subFuncs: MirFunc[] = [];
    private mirContexts_: Map<MirContextSymbol, MirContext> = new Map();
    private str2Label_: Map<string, MirLabel> = new Map();

    constructor(name: string, id_: number) {
        this.id_ = id_;
        this.name = name;
        this.body = new MirBody();
    }

    push(block: MirBlock) {
        this.body.push(block);
    }

    getOrInitCtx(ctxName: MirContextSymbol): MirContext {
        if (!this.mirContexts_.has(ctxName)) {
            this.mirContexts_.set(ctxName, new MirContext(ctxName));
        }
        return this.mirContexts_.get(ctxName)!;
    }

    get blocks(): MirBlock[] {
        return this.body.blocks;
    }

    get mirContexts(): Map<MirContextSymbol, MirContext> {
        return this.mirContexts_;
    }

    get id(): number {
        return this.id_;
    }

    blockOf(label: string): MirBlock {
        return this.body.blockOf(label);
    }

    labelOf(label: string): MirLabel | undefined {
        return this.str2Label_.get(label);
    }

    addLabel(label: string, mirLabel: MirLabel) {
        this.str2Label_.set(label, mirLabel);
    }
}