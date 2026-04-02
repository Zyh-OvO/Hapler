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

/**
 * Pass that handles array spread operations by transforming them into array literals with spread elements.
 */
export class ArraySpread implements MirFuncPass<InstinctSet> {
    get name(): string {
        return "store array spread";
    }

    /**
     * Processes all StArraySpread instincts and transforms them into spread array literals.
     * @param t - The MIR function being processed
     * @param instincts - Set of instinct operations to process
     */
    run(t: MirFunc, instincts: InstinctSet): void {
        let arraySpreads: MirInstinct[] = instincts.get(MirInstinctOp.StArraySpread);

        for (let arraySpread of arraySpreads) {
            this.processArraySpread(arraySpread);
        }
    }

    /**
     * Entry point for the pass. Retrieves instincts from context and runs the transformation.
     * @param obj - The MIR function being processed
     * @param ctx - The function context containing instincts
     */
    pipe(obj: MirFunc, ctx: MirFuncCtx): void {
        let instincts = ctx.args.get(InstinctSet);
        if (!instincts) {
            DebugAsserts.assert(false, `must have instincts ctx parameter`);
            return;
        }
        this.run(obj, instincts);
    }

    /**
     * Processes a single StArraySpread instinct by transforming it into a spread array literal.
     * @param arraySpread - The instinct to process
     */
    private processArraySpread(arraySpread: MirInstinct): void {
        let targetArray: MirStmt = arraySpread.useAt(0);
        let index: MirStmt = arraySpread.useAt(1);
        let spreadArray: MirStmt = arraySpread.useAt(2);
        let tmpArray = new MirVar("tmpArray");

        let insertStmts: MirStmt[] = [];
        let arrParts: MirStmt[] = [];

        // Add elements before the spread position
        if (!(index instanceof MirNum) || index.value > 0) {
            let slice1 = new MirGet(tmpArray, new MirStr("slice"));
            insertStmts.push(slice1);
            let call1 = new MirCallThis(slice1, tmpArray, [new MirNum(0), index]);
            insertStmts.push(call1);
            let part1 = new MirUni(MirUniOp.Spread, call1);
            insertStmts.push(part1);
            arrParts.push(part1);
        }

        // Add the spread array element
        let part2 = new MirUni(MirUniOp.Spread, spreadArray);
        insertStmts.push(part2);
        arrParts.push(part2);

        // Add elements after the spread position
        if (!(targetArray instanceof MirArray) || !(index instanceof MirNum) || index.value < targetArray.items().length) {
            let slice2 = new MirGet(tmpArray, new MirStr("slice"));
            insertStmts.push(slice2);
            let call2 = new MirCallThis(slice2, tmpArray, [index]);
            insertStmts.push(call2);
            let part3 = new MirUni(MirUniOp.Spread, call2);
            insertStmts.push(part3);
            arrParts.push(part3);
        }

        // Create new array literal with spread elements
        let newArray = new MirArray(arrParts);
        let newLength = new MirGet(newArray, new MirStr("length"));
        insertStmts.push(newLength);

        // Replace target array references
        targetArray.block!.replaceStmt(targetArray, newArray);
        targetArray.replaceUsers(newArray);
        tmpArray.replaceUsers(targetArray);
        tmpArray.remove();

        // Insert new statements after the spread instinct
        for (let insert of insertStmts) {
            arraySpread.block!.insertAfter(arraySpread, insert);
        }

        // Replace spread instinct users and remove the instinct
        arraySpread.replaceUsers(newLength);
        arraySpread.block!.remove(arraySpread);
    }
}
