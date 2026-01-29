import { MirUni } from "../../../model/mir/Mir";
import { MirFunc } from "../../../model/mir/MirFunc";
import { MirUniOp } from "../../../model/mir/MirOp";
import { DebugAsserts } from "../../../utils/DebugAsserts";
import { MirFuncPass, MirFuncCtx } from "../FuncPass";
import { MirCondSet } from "./FindAllConds";

export class ReverseCond implements MirFuncPass<MirCondSet> {
    get name(): string {
        return "reverse condition and next blocks";
    }

    run(t: MirFunc, condSet: MirCondSet): void {
        for (let mirCond of condSet.mirConds) {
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

    pipe(obj: MirFunc, ctx: MirFuncCtx): void {
        let condSet = ctx.args.get(MirCondSet);
        if (!condSet) {
            DebugAsserts.assert(false, `must have mircond set ctx parameter`);
            return;
        }
        this.run(obj, condSet);
    }
}