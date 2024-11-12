import { AbcBody, AbcFunc } from "../../model/abc/AbcFunc";
import { DeadDetect } from "../../common/DeadDect";
import { Config, Pass } from "../../core/Pass";

export class DeadBlocks implements Pass<AbcFunc> {
    get name(): string {
        throw new Error("Method not implemented.");
    }
    setConfig(config: Config): void {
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