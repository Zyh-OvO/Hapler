import { CFG } from "../../core/CFG";
import { DebugAsserts } from "../../utils/DebugAsserts";
import { AbcBlock } from "./AbcBlock";
import { AbcTrap } from "./AbcTrap";

export class AbcBody implements CFG<AbcBlock> {
    private blocks_: AbcBlock[];
    private traps_: AbcTrap[];

    constructor() {
        this.blocks_ = []
        this.traps_ = []
    }

    get entry(): AbcBlock {
        return this.blockOf("entry");
    }

    get traps(): AbcTrap[] {
        return this.traps_;
    }

    set traps(traps: AbcTrap[]) {
        this.traps_ = traps;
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
        return this.blocks_.find((v) => v.label === label)!
    }

    addTrap(exception: string,
        tries: AbcBlock[],
        catches: AbcBlock[]) {
        let abcTrap: AbcTrap = new AbcTrap(
            exception,
            tries,
            catches
        );
        this.traps.push(abcTrap);
    }
}

export class AbcFunc {
    id: number;
    name: string;
    sign: string;
    regNum: number;
    paraNum: number;
    body: AbcBody;
    constructor(name: string, sign: string, id: number, paraNum: number, regNum: number) {
        this.id = id;
        this.name = name;
        this.sign = sign;
        this.body = new AbcBody();
        this.regNum = regNum;
        this.paraNum = paraNum;
    }

    static stub(id:number): AbcFunc {
        const func = new AbcFunc(`anon#${id}`,`anon#${id}(any,any,any)`,id,3,0);
        func.body.blocks.push(new AbcBlock("entry"));
        return func;
    }

    get blocks(): AbcBlock[] {
        return this.body.blocks
    }

    get traps(): AbcTrap[] {
        return this.body.traps
    }

    blockOf(label: string): AbcBlock {
        let block = this.body.blockOf(label);
        DebugAsserts.assert(block !== undefined, `Block ${label} not found in Function ${this.id}`);
        return block;
    }

    block(label: string): AbcBlock {
        let block = new AbcBlock(label);
        this.body.push(block);
        return block;
    }
}