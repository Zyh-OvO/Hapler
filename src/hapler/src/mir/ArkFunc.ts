import { CFG, Trap } from "../core/CFG";
import { ArkBlock } from "./ArkBlock";
import { MirStmt } from "./Mir";

export class ArkBody implements CFG<ArkBlock> {
    private blocks_: ArkBlock[];

    constructor() {
        this.blocks_ = [];
    }

    get entry(): ArkBlock {
        return this.blockOf("entry");
    }
    get exit(): ArkBlock {
        return this.blockOf("exit");
    }
    get blocks(): ArkBlock[] {
        return this.blocks_;
    }
    set blocks(blocks: ArkBlock[]) {
        this.blocks_ = blocks;
    }
    get traps(): Trap<ArkBlock>[] {
        throw new Error("Method not implemented.");
    }

    push(block: ArkBlock) {
        this.blocks_.push(block);
    }

    blockOf(label: string): ArkBlock {
        return this.blocks_.find((v) => v.label == label)!;
    }
}

export class ArkFunc {
    args: MirStmt[] = [];
    parent?: ArkFunc;
    name: string;
    body: ArkBody;

    constructor(name:string) {
        this.name = name;
        this.body = new ArkBody();
    }

    push(block: ArkBlock) {
        this.body.push(block);
    }

    get blocks(): ArkBlock[] {
        return this.body.blocks;
    }

    blockOf(label: string): ArkBlock {
        return this.body.blockOf(label);
    }
}