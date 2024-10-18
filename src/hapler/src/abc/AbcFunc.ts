import { AbcBlock } from "./AbcBlock";
import { ArkInst } from "./AbcInst";

export class ArkFunc {
    name: string;
    sign: string;
    blocks_: AbcBlock[];
    constructor(name: string, sign: string) {
        this.name = name;
        this.sign = sign;
        this.blocks_ = [];
    }

    block(label: string): AbcBlock {
        let block = new AbcBlock(label);
        this.blocks_.push(block);
        return block;
    }
}