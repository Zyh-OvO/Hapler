import { Config, Pass } from "../../core/Pass";
import { MirFunc } from "../../model/mir/MirFunc";

export class ClassDefine implements Pass<MirFunc>{
    get name(): string {
        return "detach local used stmts";
    }
    setConfig(config: Config): void {
        // throw new Error("Method not implemented.");
    }
    run(t: MirFunc): void {
        // throw new Error("Method not implemented.");
    }
}