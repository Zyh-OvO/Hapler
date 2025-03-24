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

            let inserts: MirStmt[] = [];

            let slice1 = new MirGet(tmpArray, new MirStr("slice"));
            inserts.push(slice1);
            let call1 = new MirCallThis(slice1, tmpArray, [new MirNum(0), index]);
            inserts.push(call1);

            let slice2 = new MirGet(tmpArray, new MirStr("slice"));
            inserts.push(slice2);
            let call2 = new MirCallThis(slice2, tmpArray, [index]);
            inserts.push(call2);

            let part1 = new MirUni(MirUniOp.Spread, call1);
            inserts.push(part1);
            let part2 = new MirUni(MirUniOp.Spread, spreadArray);
            inserts.push(part2);
            let part3 = new MirUni(MirUniOp.Spread, call2);
            inserts.push(part3);

            let newArray = new MirArray([part1, part2, part3]);
            let newLength = new MirGet(newArray, new MirStr("length"));
            inserts.push(newLength);

            targetArray.block!.replaceStmt(targetArray, newArray);
            targetArray.replaceUsers(newArray);
            tmpArray.replaceUsers(targetArray);
            tmpArray.remove();

            for (let insert of inserts) {
                arraySpread.block!.insertAfter(arraySpread, insert);
            }

            arraySpread.replaceUsers(newLength);
            arraySpread.block!.remove(arraySpread);
        }
    }
}