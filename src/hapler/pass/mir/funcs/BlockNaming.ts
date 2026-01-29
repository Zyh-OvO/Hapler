import { Order } from "../../../core/Order";
import { MirNum, MirStr } from "../../../model/mir/Mir";
import { MirFunc } from "../../../model/mir/MirFunc";
import { MirFuncPass, MirFuncCtx } from '../FuncPass';

/**
 * Removes literal statements (numbers and strings) that are used infrequently within a basic block.
 *
 * This pass traverses all basic blocks in a MIR function and detaches literal statements
 * (MirNum and MirStr) that have less than 2 usages within the block.
 *
 * Purpose: Reduce code size by eliminating duplicate literal definitions.
 */
export class BlockNaming implements MirFuncPass {
    get name(): string {
        return "detach in-block used stmts";
    }

    run(func: MirFunc): void {
        for (let block of func.blocks) {
            for (let stmt of block.stmts()) {
                if (stmt instanceof MirNum || stmt instanceof MirStr) {
                    if (stmt.cmpUserNum(2) === Order.LT) {
                        block.detach(stmt);
                    }
                }
            }
        }
    }

    pipe(obj: MirFunc, ctx: MirFuncCtx): void {
        this.run(obj);
    }
}