import { Config, Pass } from "../../../core/Pass";
import { MirFunc } from "../../../model/mir/MirFunc";
import { MirFuncPass } from "../FuncPass";

export class BlockNaming implements MirFuncPass{
    get name(): string {
        return "detach in-block used stmts";
    }
    run(t: MirFunc): void {
        throw new Error("Method not implemented.");
    }
}