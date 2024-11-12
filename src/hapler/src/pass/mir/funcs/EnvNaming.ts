import { MirFunc } from "../../../mir/MirFunc";
import { FuncPass } from "../FuncPass";

export class EnvNaming implements FuncPass{
    get name(): string {
        return "detach local used stmts";
    }
    run(t: MirFunc): void {
        throw new Error("Method not implemented.");
    }
}