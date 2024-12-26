import { MirArray, MirBin, MirInstinct, MirMeta, MirNum, MirObject, MirStmt, MirStr } from "../../../model/mir/Mir";
import { MirFunc } from "../../../model/mir/MirFunc";
import { MirBinOp, MirInstinctOp } from "../../../model/mir/MirOp";
import { DebugAsserts } from "../../../utils/DebugAsserts";
import { MirFuncPass, MirFuncPassCtx } from "../FuncPass";
import { InstinctSet } from "./FindAllInstincts";

export class ArraySpread implements MirFuncPass {
    get name(): string {
        return "store array spread";
    }

    run(t: MirFunc, ctx: MirFuncPassCtx): void {
        let instincts = ctx.args.get(InstinctSet);
        if (!instincts) {
            DebugAsserts.assert(false, `must have instincts ctx parameter`);
            return;
        }
        let arraySpreads: MirInstinct[] = instincts.get(MirInstinctOp.StArraySpread);

        // todo: finish array spread
        for (let arraySpread of arraySpreads) {
            let targetArray: MirArray = arraySpread.useAt(0) as MirArray;
            let index: MirNum = arraySpread.useAt(1) as MirNum;
            let spreadElements: MirStmt = arraySpread.useAt(2) as MirStmt;
        }
    }
}