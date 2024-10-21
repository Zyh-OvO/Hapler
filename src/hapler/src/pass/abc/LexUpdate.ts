// 每个lexblock可能对lex env有push或者pop动作，导致lex index变化，需要遍历cfg静态求解lex index
// 最终的求解的结果是每个基本块的输出lex index (index+update)应该是相同的，但是exit不需要，它直接退出了

import { DebugAsserts } from "../../utils/DebugAsserts";

import { AbcFunc } from "../../abc/AbcFunc";
import { ArkOp } from "../../abc/ArkOp";
import { Config, Pass } from "../../core/Pass";
import { CFG, LexBlock } from "../../core/CFG";

export class UpdateLex implements Pass<AbcFunc> {
    get name(): string {
        throw new Error("Method not implemented.");
    }
    setConfig(config: Config): void {
    }
    run(t: AbcFunc): void {
        throw new Error("Method not implemented.");
    }

    // 同时，有可能会有try catch 导致 lex不平衡情况，目前可以不管，可以为此设计一下，方便后期扩展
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