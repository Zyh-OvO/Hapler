import { AbcBlock } from "./AbcBlock";
import { AbcInst } from "./AbcInst";
import { AbcTrap } from "./AbcTrap";

export class AbcFunc {
    name: string;
    sign: string;
    blocks_: AbcBlock[];
    traps_: AbcTrap[];
    constructor(name: string, sign: string) {
        this.name = name;
        this.sign = sign;
        this.blocks_ = [];
        this.traps_ = [];
    }

    block(label: string): AbcBlock {
        let block = new AbcBlock(label);
        this.blocks_.push(block);
        return block;
    }
}