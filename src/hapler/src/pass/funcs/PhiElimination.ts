import { Config, Pass } from "../../core/Pass";
import { ArkFunc } from "../../mir/ArkFunc";
import { MirStmt } from "../../mir/Mir";
export class PhiSet {
    phi: Set<MirStmt> = new Set();
}
export class PhiElimination implements Pass<ArkFunc, PhiSet> {
    get name(): string {
        return "detach local used stmts";
    }
    setConfig(config: Config): void {
        throw new Error("Method not implemented.");
    }
    run(t: ArkFunc, arg: PhiSet): void {
        throw new Error("Method not implemented.");
    }
}