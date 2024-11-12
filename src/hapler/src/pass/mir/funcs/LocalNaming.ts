import { MirFunc } from "../../../mir/MirFunc";
import { FuncCtx, FuncPass } from "../FuncPass";

export class LocalNaming implements FuncPass {
    get name(): string {
        return "detach in-function used stmts";
    }
    run(t: MirFunc, ctx: FuncCtx): void {
        throw new Error("Method not implemented.");
    }
}