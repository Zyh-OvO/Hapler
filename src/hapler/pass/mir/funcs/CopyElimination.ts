import { MirFunc } from "../../../model/mir/MirFunc";
import { MirFuncPass, MirFuncCtx } from "../FuncPass";

export class CopyElimination implements MirFuncPass<void> {
    get name(): string {
        return "detach local used stmts";
    }

    run(t: MirFunc): void {
        throw new Error("Method not implemented.");
    }

    pipe(obj: MirFunc, ctx: MirFuncCtx): void {
        this.run(obj);
    }
}