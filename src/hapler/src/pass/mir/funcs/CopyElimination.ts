import { MirFunc } from "../../../model/mir/MirFunc";
import { MirFuncPass } from "../FuncPass";

export class CopyElimination implements MirFuncPass{
    get name(): string {
        return "detach local used stmts";
    }
    run(t: MirFunc): void {
        throw new Error("Method not implemented.");
    }
}