import { Config, Pass } from "../../core/Pass";
import { ArkFunc } from "../../mir/ArkFunc";

export class CopyElimination implements Pass<ArkFunc>{
    get name(): string {
        return "detach local used stmts";
    }
    setConfig(config: Config): void {
        throw new Error("Method not implemented.");
    }
    run(t: ArkFunc): void {
        throw new Error("Method not implemented.");
    }
}