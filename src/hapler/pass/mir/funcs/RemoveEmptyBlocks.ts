import { MirGoto } from "../../../model/mir/Mir";
import { MirBlock } from "../../../model/mir/MirBlock";
import { MirFunc } from "../../../model/mir/MirFunc";
import { DebugAsserts } from "../../../utils/DebugAsserts";
import { MirFuncPass, MirFuncCtx } from "../FuncPass";

export class RemoveEmptyBlocks implements MirFuncPass<void> {
    get name(): string {
        return "remove empty blocks";
    }
    run(t: MirFunc): void {
        let emptyBlocks: MirBlock[] = [];
        for (let block of t.blocks) {
            if (block.label !== "entry") {
                let mirLabel = t.labelOf(block.label)!;
                DebugAsserts.assert(mirLabel !== undefined, "label not found");
                let stmts = Array.from(block.stmts());
                if ((stmts.length === 0 && block.nexts.length === 1) || (stmts.length === 1 && stmts[0] instanceof MirGoto)) {
                    let nextBlock = block.nexts[0] as MirBlock;
                    let nextLabel = t.labelOf(nextBlock.label)!;
                    DebugAsserts.assert(nextLabel !== undefined, "label not found");
                    mirLabel.replaceUsers(nextLabel);
                    nextBlock.prevs = nextBlock.prevs.filter((v) => v !== block);
                    for (let prev of block.prevs) {
                        prev.nexts = prev.nexts.map((v) => (v === block ? nextBlock : v));
                        // prev.nexts = [...new Set(prev.nexts)];
                        nextBlock.prevs.push(prev);
                        // nextBlock.prevs = [...new Set(nextBlock.prevs)];
                    }
                    block.nexts = [];
                    block.prevs = [];
                    emptyBlocks.push(block);
                }
            }
        }
        t.blocks = t.blocks.filter((block) => !emptyBlocks.includes(block));

        for (const trap of t.traps) {
            trap.tries = trap.tries.filter(tryBlock => !emptyBlocks.includes(tryBlock));
            trap.catches = trap.catches.filter(catchBlock => !emptyBlocks.includes(catchBlock));
        }
    }

    pipe(obj: MirFunc, ctx: MirFuncCtx): void {
        this.run(obj);
    }
}