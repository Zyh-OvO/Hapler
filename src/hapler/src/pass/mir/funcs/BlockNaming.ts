import { Config, Pass } from "../../../core/Pass";
import { MirFunc } from "../../../mir/MirFunc";
import { FuncPass } from "../FuncPass";

export class BlockNaming implements FuncPass{
    get name(): string {
        return "detach in-block used stmts";
    }
    run(t: MirFunc): void {
        throw new Error("Method not implemented.");
    }
}