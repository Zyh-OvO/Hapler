import { MirArray, MirCallThis, MirGet, MirInstinct, MirNum, MirStmt, MirStr, MirUni, MirVar } from "../../../model/mir/Mir";
import { MirFunc } from "../../../model/mir/MirFunc";
import { MirInstinctOp, MirUniOp } from "../../../model/mir/MirOp";
import { DebugAsserts } from "../../../utils/DebugAsserts";
import { MirFuncPass, MirFuncCtx } from "../FuncPass";
import { InstinctSet } from "./FindAllInstincts";

/*
* This pass processes the array spread instinct.
*
* Due to the limitations of ArkTS, starrayspread will only occur in the following two cases:
* 1. When passed to a rest argument, e.g., func(a, b, ...c)
* 2. Copy an array to an array literal, e.g., let a = [...b]
*/

export class ArraySpread implements MirFuncPass<InstinctSet> {
    get name(): string {
        return "store array spread";
    }

    run(t: MirFunc, instincts: InstinctSet): void {
        let arraySpreads: MirInstinct[] = instincts.get(MirInstinctOp.StArraySpread);

        for (let arraySpread of arraySpreads) {
            let targetArray: MirStmt = arraySpread.useAt(0);
            let index: MirStmt = arraySpread.useAt(1);
            let spreadArray: MirStmt = arraySpread.useAt(2);

            let tmpArray = new MirVar("tmpArray");

            let insertStmts: MirStmt[] = [];
            let arrParts: MirStmt[] = [];

            if (!(index instanceof MirNum) || index.value > 0) {
                let slice1 = new MirGet(tmpArray, new MirStr("slice"));
                insertStmts.push(slice1);
                let call1 = new MirCallThis(slice1, tmpArray, [new MirNum(0), index]);
                insertStmts.push(call1);
                let part1 = new MirUni(MirUniOp.Spread, call1);
                insertStmts.push(part1);
                arrParts.push(part1);
            }

            let part2 = new MirUni(MirUniOp.Spread, spreadArray);
            insertStmts.push(part2);
            arrParts.push(part2);

            if (!(targetArray instanceof MirArray) || !(index instanceof MirNum) || index.value < targetArray.items().length) {
                let slice2 = new MirGet(tmpArray, new MirStr("slice"));
                insertStmts.push(slice2);
                let call2 = new MirCallThis(slice2, tmpArray, [index]);
                insertStmts.push(call2);
                let part3 = new MirUni(MirUniOp.Spread, call2);
                insertStmts.push(part3);
                arrParts.push(part3);
            }

            let newArray = new MirArray(arrParts);
            let newLength = new MirGet(newArray, new MirStr("length"));
            insertStmts.push(newLength);

            targetArray.block!.replaceStmt(targetArray, newArray);
            targetArray.replaceUsers(newArray);
            tmpArray.replaceUsers(targetArray);
            tmpArray.remove();

            for (let insert of insertStmts) {
                arraySpread.block!.insertAfter(arraySpread, insert);
            }

            arraySpread.replaceUsers(newLength);
            arraySpread.block!.remove(arraySpread);
        }
    }

    pipe(obj: MirFunc, ctx: MirFuncCtx): void {
        let instincts = ctx.args.get(InstinctSet);
        if (!instincts) {
            DebugAsserts.assert(false, `must have instincts ctx parameter`);
            return;
        }
        this.run(obj, instincts);
    }
}