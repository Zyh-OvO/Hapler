import { AbcBody, AbcFunc } from "../../model/abc/AbcFunc";
import { DeadDetect } from "../../common/DeadDect";
import { Pass } from "../../core/Pass";

export class DeadBlocks implements Pass<AbcFunc> {
    get name(): string {
        return "remove unreachable blocks";
    }
    run(t: AbcFunc) {
        // remove dead blocks
        const deadBlocks = DeadDetect.detect(t.body);
        t.body.blocks = t.body.blocks.filter(block => !deadBlocks.includes(block));
        for (const liveBlock of t.body.blocks) {
            liveBlock.nexts = liveBlock.nexts.filter(next => !deadBlocks.includes(next));
            liveBlock.prevs = liveBlock.prevs.filter(prev => !deadBlocks.includes(prev));
        }
    }
}