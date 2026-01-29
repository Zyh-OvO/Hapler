import { DeadDetect } from "../../../common/DeadDect";
import { MirFunc } from "../../../model/mir/MirFunc";
import { MirFuncPass, MirFuncCtx } from '../FuncPass';

export class DeadBlocks implements MirFuncPass {
    get name(): string {
        return "remove unreachable blocks";
    }

    run(mirFunc: MirFunc): void {
        // remove dead blocks
        const deadBlocks = DeadDetect.detect(mirFunc.body);
        for (const block of deadBlocks) {
            // dead block若作为其他block的前驱或后继，需要相应地在其他block的前驱和后继里删除该dead block，无需重新链接dead block的前驱和后继
            for (const prev of block.prevs) {
                prev.nexts = prev.nexts.filter(next => next !== block);
            }
            for (const next of block.nexts) {
                next.prevs = next.prevs.filter(prev => prev !==block);
            }
        }
        // TODO: 需要删除block中的stmt，以及stmt中的def use信息，否则会影响def use关系
        mirFunc.body.blocks = mirFunc.body.blocks.filter(block => !deadBlocks.includes(block));

        for (const trap of mirFunc.body.traps) {
            trap.tries = trap.tries.filter(tryBlock => !deadBlocks.includes(tryBlock));
            trap.catches = trap.catches.filter(catchBlock => !deadBlocks.includes(catchBlock));
        }
    }

    pipe(obj: MirFunc, ctx: MirFuncCtx): void {
        this.run(obj);
    }
}