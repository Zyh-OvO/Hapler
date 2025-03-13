import { DebugAsserts } from "../../utils/DebugAsserts";
import { AbcFunc } from "../../model/abc/AbcFunc";
import { Pass } from "../../core/Pass";
import { CFG, LexBlock } from "../../core/CFG";

export class UpdateLex implements Pass<AbcFunc> {
    get name(): string {
        return "update lex of every block";
    }

    run(t: AbcFunc): void {
        this.update(t.body);
    }

    update(cfg: CFG<LexBlock>): CFG<LexBlock> {
        const blockIndex = new Map<LexBlock, number>();
        const visiting = new Set<LexBlock>();
        const completed = new Set<LexBlock>();
        const initialIndex = cfg.entry.index;

        const toVisit = [cfg.entry];
        // Initialize the blockIndex with the entry block's index
        blockIndex.set(cfg.entry, initialIndex);

        while (toVisit.length > 0) {
            const current = toVisit.pop()!;
            visiting.delete(current);
            completed.add(current);

            const currentIndex = blockIndex.get(current)! + current.update;

            for (const nblock of current.nexts) {
                const nlex = nblock as LexBlock;
                if (completed.has(nlex)) continue;

                const nextIndex = blockIndex.get(nlex) ?? currentIndex;
                if (visiting.has(nlex)) {
                    DebugAsserts.assertEq(nextIndex, currentIndex, "Lexical environment is not balanced within loops.")
                } else {
                    visiting.add(nlex);
                    blockIndex.set(nlex, nextIndex);
                    toVisit.push(nlex);
                }
            }

            // Handle try-catch blocks as needed
            for (const trap of cfg.traps) {
                if (trap.tries.includes(current)) {
                    for (const catchBlock of trap.catches) {
                        if (!completed.has(catchBlock) && !visiting.has(catchBlock)) {
                            const catchIndex = blockIndex.get(catchBlock) ?? currentIndex;
                            visiting.add(catchBlock);
                            blockIndex.set(catchBlock, catchIndex);
                            toVisit.push(catchBlock);
                        }
                    }
                }
            }
        }

        // Update each block's final index according to the blockIndex
        cfg.blocks.forEach(block => {
            block.index = blockIndex.get(block)!;
        });

        return cfg;
    }
}