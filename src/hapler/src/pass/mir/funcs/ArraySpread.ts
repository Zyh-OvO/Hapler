import { MirArray, MirInstinct, MirNum, MirStmt } from "../../../model/mir/Mir";
import { MirFunc } from "../../../model/mir/MirFunc";
import { MirInstinctOp } from "../../../model/mir/MirOp";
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
            let targetArray: MirArray = arraySpread.useAt(0) as MirArray;
            DebugAsserts.assert(targetArray instanceof MirArray, `targetArray must be MirArray`);
            let index: MirNum = arraySpread.useAt(1) as MirNum;
            DebugAsserts.assert(index instanceof MirNum, `index must be MirNum`);
            let spreadArray: MirArray = arraySpread.useAt(2) as MirArray;
            DebugAsserts.assert(spreadArray instanceof MirArray, `spreadArray must be MirArray`);
            
            let oldItems = targetArray.items();
            let newItems = [...oldItems.slice(0, index.value), ...spreadArray.items(), ...oldItems.slice(index.value)];
            let newArray = new MirArray(newItems);

            targetArray.replaceUsers(newArray);
            targetArray.remove();
            targetArray.block!.replace(targetArray, newArray);

            let newLength = new MirNum(newItems.length);
            arraySpread.replaceUsers(newLength);
            arraySpread.block!.remove(arraySpread);
        }
    }
}