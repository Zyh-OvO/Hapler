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

        let { insertStmts, newArray, newLength } = this.buildArrayParts(tmpArray, targetArray, index, spreadArray);
        this.applyTransformation(arraySpread, targetArray, tmpArray, insertStmts, newArray, newLength);
    }

    /**
     * Builds the array parts for the spread operation.
     * @param tmpArray - The temporary array variable
     * @param targetArray - The target array statement
     * @param index - The index where spread occurs
     * @param spreadArray - The array to spread
     * @returns Object containing insertion statements, new array, and new length
     */
    private buildArrayParts(
        tmpArray: MirVar,
        targetArray: MirStmt,
        index: MirStmt,
        spreadArray: MirStmt
    ): {
        insertStmts: MirStmt[];
        newArray: MirArray;
        newLength: MirStmt;
    } {
        let insertStmts: MirStmt[] = [];
        let arrParts: MirStmt[] = [];

        // Add elements before the spread position
        if (!(index instanceof MirNum) || index.value > 0) {
            let slice = new MirGet(tmpArray, new MirStr("slice"));
            insertStmts.push(slice);
            let call = new MirCallThis(slice, tmpArray, [new MirNum(0), index]);
            insertStmts.push(call);
            let spread = new MirUni(MirUniOp.Spread, call);
            insertStmts.push(spread);
            arrParts.push(spread);
        }

        // Add the spread array element
        let spread = new MirUni(MirUniOp.Spread, spreadArray);
        insertStmts.push(spread);
        arrParts.push(spread);

        // Add elements after the spread position
        if (!(targetArray instanceof MirArray) || !(index instanceof MirNum) || index.value < targetArray.items().length) {
            let slice = new MirGet(tmpArray, new MirStr("slice"));
            insertStmts.push(slice);
            let call = new MirCallThis(slice, tmpArray, [index]);
            insertStmts.push(call);
            let spread = new MirUni(MirUniOp.Spread, call);
            insertStmts.push(spread);
            arrParts.push(spread);
        }

        // Create new array literal with spread elements
        let newArray = new MirArray(arrParts);
        let newLength = new MirGet(newArray, new MirStr("length"));
        insertStmts.push(newLength);

        return { insertStmts, newArray, newLength };
    }

    /**
     * Applies the transformation to the MIR.
     * @param arraySpread - The instinct being transformed
     * @param targetArray - The target array statement
     * @param tmpArray - The temporary array variable
     * @param insertStmts - Statements to insert
     * @param newArray - The new array literal
     * @param newLength - The new length statement
     */
    private applyTransformation(
        arraySpread: MirInstinct,
        targetArray: MirStmt,
        tmpArray: MirVar,
        insertStmts: MirStmt[],
        newArray: MirArray,
        newLength: MirStmt
    ): void {
        // Replace target array references
        targetArray.block!.replaceStmt(targetArray, newArray);
        targetArray.replaceUsers(newArray);
        tmpArray.replaceUsers(targetArray);
        tmpArray.remove();

        // Insert new statements after the spread instinct
        for (let stmt of insertStmts) {
            arraySpread.block!.insertAfter(arraySpread, stmt);
        }

        // Replace spread instinct users and remove the instinct
        arraySpread.replaceUsers(newLength);
        arraySpread.block!.remove(arraySpread);
    }
}
