import { MirArray, MirCallThis, MirGet, MirInstinct, MirNum, MirStmt, MirStr, MirUni, MirVar } from "../../../model/mir/Mir";
import { MirFunc } from "../../../model/mir/MirFunc";
import { MirInstinctOp, MirUniOp } from "../../../model/mir/MirOp";
import { DebugAsserts } from "../../../utils/DebugAsserts";
import { MirFuncPass, MirFuncPassCtx } from "../FuncPass";
import { InstinctSet } from "./FindAllInstincts";

export class NewTargetDelete implements MirFuncPass {
    get name(): string {
        return "delete NewTarget";
    }

    run(t: MirFunc, ctx: MirFuncPassCtx): void {
        
    }
}