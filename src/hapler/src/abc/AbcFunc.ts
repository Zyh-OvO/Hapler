import { CFG, Trap } from "../core/CFG";
import { AbcBlock } from "./AbcBlock";
import { AbcInst } from "./AbcInst";
import { AbcTrap } from "./AbcTrap";

export class AbcBody implements CFG<AbcBlock> {
    private blocks_: AbcBlock[];

    constructor() {
        this.blocks_ = []
    }

    get entry(): AbcBlock {
        return this.blockOf("entry");
    }
    get exit(): AbcBlock {
        return this.blockOf("exit");
    }
    get traps(): Trap<AbcBlock>[] {
        throw new Error("Method not implemented.");
    }

    get blocks(): AbcBlock[] {
        return this.blocks_
    }
    set blocks(blocks: AbcBlock[]) {
        this.blocks_ = blocks
    }

    push(block: AbcBlock): AbcBlock {
        this.blocks_.push(block);
        return block;
    }

    blockOf(label: string): AbcBlock {
        return this.blocks_.find((v) => v.label == label)!
    }
}

export class AbcFunc {
    name: string;
    sign: string;
    regNum: number;
    paraNum: number;
    body: AbcBody;
    traps_: AbcTrap[];
    dot: string;
    constructor(name: string, sign: string) {
        this.name = name;
        this.sign = sign;
        this.body = new AbcBody();
        this.traps_ = [];
        this.regNum = 0;
        this.paraNum = 0;
        this.dot = "";
    }

    get blocks(): AbcBlock[] {
        return this.body.blocks
    }

    blockOf(label: string): AbcBlock {
        return this.body.blockOf(label)
    }

    block(label: string): AbcBlock {
        let block = new AbcBlock(label);
        this.body.push(block);
        return block;
    }

    addTrap(catchBeginLabel: string,
        catchEndLabel: string,
        exceptionRecord: string,
        tryBeginLabel: string,
        tryEndLabel: string) {
        let trap_ : AbcTrap = new AbcTrap(
            catchBeginLabel, 
            catchEndLabel, 
            exceptionRecord, 
            tryBeginLabel, 
            tryEndLabel
        );
        this.traps_.push(trap_);
    }
}