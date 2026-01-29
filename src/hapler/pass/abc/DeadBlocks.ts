import { AbcFunc } from '../../model/abc/AbcFunc';
import { AbcFuncCtx, AbcFuncPass } from './AbcFuncPass';
import { DeadDetect } from '../../common/DeadDect';

export class DeadBlocks implements AbcFuncPass {
    get name(): string {
        return 'remove unreachable blocks';
    }

    run(abcFunc: AbcFunc) {
        // remove dead blocks
        const deadBlocks = DeadDetect.detect(abcFunc.body);
        for (const block of deadBlocks) {
            // dead block若作为其他block的前驱或后继，需要相应地在其他block的前驱和后继里删除该dead block，无需重新链接dead block的前驱和后继
            for (const prev of block.prevs) {
                prev.nexts = prev.nexts.filter(next => next !== block);
            }
            for (const next of block.nexts) {
                next.prevs = next.prevs.filter(prev => prev !== block);
            }
        }
        abcFunc.body.blocks = abcFunc.body.blocks.filter(block => !deadBlocks.includes(block));

        for (const trap of abcFunc.body.traps) {
            trap.tries = trap.tries.filter(tryBlock => !deadBlocks.includes(tryBlock));
            trap.catches = trap.catches.filter(catchBlock => !deadBlocks.includes(catchBlock));
        }
        // remove empty traps
        abcFunc.body.traps = abcFunc.body.traps.filter(t => t.tries.length > 0);
    }

    pipe(obj: AbcFunc, ctx: AbcFuncCtx) {
        this.run(obj);
    }
}
