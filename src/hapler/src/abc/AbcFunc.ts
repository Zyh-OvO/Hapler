import { AbcBlock } from "./AbcBlock";
import { AbcInst } from "./AbcInst";
import { AbcTrap } from "./AbcTrap";

export class AbcFunc implements CFG<AbcBlock> {
    name: string;
    sign: string;
    regNum:number;
    paraNum:number;
    private blocks_: AbcBlock[];
    traps_: AbcTrap[];
    constructor(name: string, sign: string) {
        this.name = name;
        this.sign = sign;
        this.blocks_ = [];
        this.traps_ = [];
        // todo
        this.regNum = 0;
        this.paraNum = 0;
    }
    get entry(): AbcBlock {
        throw new Error("Method not implemented.");
    }
    get exit(): AbcBlock {
        throw new Error("Method not implemented.");
    }
    get traps(): Trap<AbcBlock>[] {
        throw new Error("Method not implemented.");
    }

    get blocks(): AbcBlock[] {
        return this.blocks_
    }
    block(label: string): AbcBlock {
        let block = new AbcBlock(label);
        this.blocks_.push(block);
        return block;
    }

    blockOf(label: string): AbcBlock {
        return this.blocks_.find((v) => v.label == label)!
    }
}