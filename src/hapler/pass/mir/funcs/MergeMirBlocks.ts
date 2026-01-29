import { MirGoto, MirStmt } from "../../../model/mir/Mir";
import { MirBlock } from "../../../model/mir/MirBlock";
import { MirFunc, MirTrap } from "../../../model/mir/MirFunc";
import { MirFuncPass, MirFuncCtx } from "../FuncPass";


export class MergeMirBlocks implements MirFuncPass {
    get name(): string {
        return "merge mir blocks";
    }
    run(t: MirFunc): void {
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

    private mergeBlocks(func: MirFunc, block1: MirBlock, block2: MirBlock): MirBlock {
        if (block1.last() && block1.last() instanceof MirGoto) {
            block1.remove(block1.last()!);
        }
        for (const stmt of block2.stmts()) {
            block1.push(stmt as MirStmt);
        }

        block1.nexts = block2.nexts;
        for (let nextBlock of block2.nexts) {
            nextBlock.prevs = nextBlock.prevs.map((prev) =>
                prev === block2 ? block1 : prev
            );
        }

        func.blocks = func.blocks.filter((block) => block !== block2);

        for (const trap of func.traps) {
            if (trap.tries.includes(block2)) {
                trap.tries = trap.tries.filter((block) => block !== block2);
            }
            if (trap.catches.includes(block2)) {
                trap.catches = trap.catches.filter((block) => block !== block2);
            }
        }

        return block1;
    }

    private blockInTrap(block: MirBlock, func: MirFunc): { trap: MirTrap, section: string } | undefined {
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

    pipe(obj: MirFunc, ctx: MirFuncCtx): void {
        this.run(obj);
    }
}