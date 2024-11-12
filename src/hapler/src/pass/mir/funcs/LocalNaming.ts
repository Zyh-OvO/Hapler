import { MirFunc } from "../../../model/mir/MirFunc";
import { MirFuncCtx, MirFuncPass } from "../FuncPass";

export class LocalNaming implements MirFuncPass {
    get name(): string {
        return "detach in-function used stmts";
    }
    run(t: MirFunc, ctx: MirFuncCtx): void {
        throw new Error("Method not implemented.");
    }
}