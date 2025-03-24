import { MirFunc } from "../../../model/mir/MirFunc";
import { MirFuncPass, MirFuncPassCtx } from "../FuncPass";

export class RemoveNewTarget implements MirFuncPass {
    get name(): string {
        return "delete NewTarget";
    }

    run(t: MirFunc, ctx: MirFuncPassCtx): void {
        
    }
}