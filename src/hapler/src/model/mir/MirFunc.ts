import { CFG, Trap } from "../../core/CFG";
import { MirBlock as MirBlock } from "./MirBlock";
import { MirArg, MirContext, MirStmt, MirValue } from "./Mir";
import { MirClass } from "./MirClass";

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
        return this.blocks_.find((v) => v.label == label)!;
    }
}

export class MirFunc {
    args: MirValue[] = [];
    parent?: MirFunc;
    name: string;
    body: MirBody;
    //defined classes in func
    classes: MirClass[] = [];

    constructor(name: string) {
        this.name = name;
        this.body = new MirBody();
    }

    push(block: MirBlock) {
        this.body.push(block);
    }

    get blocks(): MirBlock[] {
        return this.body.blocks;
    }

    blockOf(label: string): MirBlock {
        return this.body.blockOf(label);
    }
}