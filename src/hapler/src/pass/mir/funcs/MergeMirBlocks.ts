import { MirBlock } from "../../../model/mir/MirBlock";
import { MirFunc } from "../../../model/mir/MirFunc";
import { MirFuncPass } from "../FuncPass";


export class MergeMirBlocks implements MirFuncPass {
    get name(): string {
        return "merge mir blocks";
    }
    run(t: MirFunc): void {
        let i = 0;
        while (i < t.blocks.length) {
            let block = t.blocks[i];
            if (!block.stmts().header() && block.nexts.length === 1 && block.label != "entry") {
                let nextBlock = block.nexts[0] as MirBlock;
                this.mergeBlocks(t, nextBlock, block);
                continue;
            }
            i++;
        }
    }

    mergeBlocks(func: MirFunc, block1: MirBlock, block2: MirBlock): MirBlock {
        block1.nexts = block2.nexts;
        for (let nextBlock of block2.nexts) {
            nextBlock.prevs = nextBlock.prevs.map((prev) =>
                prev === block2 ? block1 : prev
            );
        }
    
        func.body.blocks = func.blocks.filter((block) => block !== block2);
    
        return block1;
    }
}