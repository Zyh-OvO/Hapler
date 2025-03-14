import { VisitMirFunc } from "../../../common/mir/VisitMirFunc";
import { MirCond, MirUni } from "../../../model/mir/Mir";
import { MirFunc } from "../../../model/mir/MirFunc";
import { MirUniOp } from "../../../model/mir/MirOp";
import { DebugAsserts } from "../../../utils/DebugAsserts";
import { MirFuncPass, MirFuncPassCtx } from "../FuncPass";


export class ReverseCond implements MirFuncPass {
    get name(): string {
        return "reverse condition and next blocks";
    }

    run(t: MirFunc, ctx: MirFuncPassCtx): void {
        let visitFunc = new VisitMirFunc(t);
        let conds: MirCond[] = [];

        for (let block of t.blocks) {
            let lastStmt = block.last();
            if (lastStmt instanceof MirCond) {
                conds.push(lastStmt);
            }
        }

        for (let mirCond of conds) {
            let reverseCond = new MirUni(MirUniOp.Not, mirCond.cond());
            mirCond.replaceUse(0, reverseCond);
            let trueLabel = mirCond.trueLabel();
            let falseLabel = mirCond.falseLabel();
            mirCond.replaceUse(1, falseLabel);
            mirCond.replaceUse(2, trueLabel);
            let block = mirCond.block;
            DebugAsserts.assert(block !== undefined, "mirCond block is undefined");
            block?.nexts.reverse();
        }

    }
}