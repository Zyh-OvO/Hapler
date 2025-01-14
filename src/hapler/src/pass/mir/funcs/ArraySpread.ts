import { MirArray, MirCallThis, MirGet, MirInstinct, MirNum, MirStmt, MirStr, MirUni, MirVar } from "../../../model/mir/Mir";
import { MirFunc } from "../../../model/mir/MirFunc";
import { MirInstinctOp, MirUniOp } from "../../../model/mir/MirOp";
import { DebugAsserts } from "../../../utils/DebugAsserts";
import { MirFuncPass, MirFuncPassCtx } from "../FuncPass";
import { InstinctSet } from "./FindAllInstincts";

/*
* This pass processes the array spread instinct.
*
* Due to the limitations of ArkTS, starrayspread will only occur in the following two cases:
* 1. When passed to a rest argument, e.g., func(a, b, ...c)
* 2. Copy an array to an array literal, e.g., let a = [...b]
*/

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

        for (let arraySpread of arraySpreads) {
            let targetArray: MirStmt = arraySpread.useAt(0);
            let index: MirStmt = arraySpread.useAt(1);
            let spreadArray: MirStmt = arraySpread.useAt(2);

            let tmpArray = new MirVar("tmpArray");

            let slice1 = new MirGet(tmpArray, new MirStr("slice"));
            let call1 = new MirCallThis(slice1, tmpArray, [new MirNum(0), index]);
            let slice2 = new MirGet(spreadArray, new MirStr("slice"));
            let call2 = new MirCallThis(slice2, tmpArray, [index]);

            let part1 = new MirUni(MirUniOp.Spread, call1);
            let part2 = new MirUni(MirUniOp.Spread, spreadArray);
            let part3 = new MirUni(MirUniOp.Spread, call2);

            let newArray = new MirArray([part1, part2, part3]);
            let newLength = new MirGet(newArray, new MirStr("length"));

            targetArray.block!.replaceStmt(targetArray, newArray);
            targetArray.replaceUsers(newArray);
            tmpArray.replaceUsers(targetArray);
            tmpArray.remove();

            arraySpread.replaceUsers(newLength);
            arraySpread.remove();
            arraySpread.block!.remove(arraySpread);
        }
    }
}