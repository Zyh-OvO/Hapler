import { MirFunc } from "../../../model/mir/MirFunc";
import { MirFuncPassMgr, MirFuncPass } from "../FuncPass";

export class LocalNaming implements MirFuncPass {
    get name(): string {
        return "detach in-function used stmts";
    }
    run(t: MirFunc, ctx: MirFuncPassMgr): void {
        throw new Error("Method not implemented.");
    }
}