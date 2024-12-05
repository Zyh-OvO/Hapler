import { AbcBody, AbcFunc } from "../../model/abc/AbcFunc";
import { Pass } from "../../core/Pass";
import { AbcBlock } from "../../model/abc/AbcBlock";

export class MergeBlocks implements Pass<AbcFunc> {
    get name(): string {
        return "remove unreachable blocks";
    }
    run(t: AbcFunc) {
        let i = 0;
        while (i < t.blocks.length) {
            let block = t.blocks[i];
            if (block.nexts.length === 1 && block.label != "entry" && !this.blockInTrap(block, t)) {
                let nextBlock = block.nexts[0] as AbcBlock;
                if (nextBlock.prevs.length === 1 && nextBlock.label != "exit" && !this.blockInTrap(block, t)) {
                    this.mergeBlocks(t, block, nextBlock);
                    continue;
                }
            }
            i++;
        }
    }

    mergeBlocks(func: AbcFunc, block1: AbcBlock, block2: AbcBlock): AbcBlock {
        block1.insts.push(...block2.insts);
    
        block1.nexts = block2.nexts;
        for (let nextBlock of block2.nexts) {
            nextBlock.prevs = nextBlock.prevs.map((prev) =>
                prev === block2 ? block1 : prev
            );
        }
    
        func.body.blocks = func.blocks.filter((block) => block !== block2);
    
        return block1;
    }

    blockInTrap(block: AbcBlock, func: AbcFunc): boolean{
        for(let trap of func.traps) {
            if(trap.tries.includes(block)) {
                return true;
            }
            if(trap.catches.includes(block)) {
                return true;
            }
        }
        return false;
    }
}