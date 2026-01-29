import { AbcBlock } from "../../model/abc/AbcBlock";
import { AbcBody, AbcFunc } from "../../model/abc/AbcFunc";
import { AbcFuncCtx, AbcFuncPass } from './AbcFuncPass';
import { AbcOp } from "../../model/abc/AbcOp";
import { AbcTrap } from "../../model/abc/AbcTrap";

export class MergeBlocks implements AbcFuncPass {
    get name(): string {
        return "merge abc blocks";
    }

    run(t: AbcFunc) {
        let i = 0;
        while (i < t.blocks.length) {
            let block = t.blocks[i];
            if (block.nexts.length === 1 && block.label !== "entry") {
                let nextBlock = block.nexts[0];
                if (nextBlock.prevs.length === 1) {
                    const blockTrap = this.blockInTrap(block, t);
                    const nextBlockTrap = this.blockInTrap(nextBlock, t);
                    // merge block not in trap
                    if (!blockTrap && !nextBlockTrap) {
                        this.mergeBlocks(t, block, nextBlock);
                        continue;
                    }
                    // merge block in the same trap
                    else if (blockTrap && nextBlockTrap) {
                        if (blockTrap.trap === nextBlockTrap.trap && blockTrap.section === nextBlockTrap.section) {
                            this.mergeBlocks(t, block, nextBlock);
                            continue;
                        }
                    }
                }
            }
            i++;
        }
    }

    private mergeBlocks(func: AbcFunc, block1: AbcBlock, block2: AbcBlock): AbcBlock {
        if(block1.last() && block1.last()!.op === AbcOp.JMP) {
            block1.insts.pop();
        }
        block1.insts.push(...block2.insts);

        block1.nexts = block2.nexts;
        for (let nextBlock of block2.nexts) {
            nextBlock.prevs = nextBlock.prevs.map((prev) =>
                prev === block2 ? block1 : prev
            );
        }

        func.body.blocks = func.blocks.filter((block) => block !== block2);

        for (const trap of func.body.traps) {
            if (trap.tries.includes(block2)) {
                trap.tries = trap.tries.filter((block) => block !== block2);
            }
            if (trap.catches.includes(block2)) {
                trap.catches = trap.catches.filter((block) => block !== block2);
            }
        }

        return block1;
    }

    private blockInTrap(block: AbcBlock, func: AbcFunc): { trap: AbcTrap, section: string } | undefined {
        let ret;
        let blockCnt = -1;
        for (let trap of func.traps) {
            if (trap.tries.includes(block)) {
                if (!ret || trap.tries.length < blockCnt) {
                    blockCnt = trap.tries.length;
                    ret = { trap, section: 'try' };
                }
            }
            if (trap.catches.includes(block)) {
                if (!ret || trap.catches.length < blockCnt) {
                    blockCnt = trap.catches.length;
                    ret = { trap, section: 'catch' };
                }
            }
        }
        return ret;
    }

    pipe(obj: AbcFunc, ctx: AbcFuncCtx) {
        this.run(obj);
    }
}
