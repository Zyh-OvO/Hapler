import { Config, Pass } from "../../core/Pass";
import { Unit } from "../../core/Unit";
import { ArkFunc } from "../../mir/ArkFunc";

export class Mir2Text implements Pass<ArkFunc, void, string> {
    nodes: Map<Unit, number>;
    constructor() {
        this.nodes = new Map();
    }
    get name(): string {
        return "mir nodes to string";
    }
    setConfig(config: Config): void {
    }
    nodeText(){}
    run(t: ArkFunc): string {
        return "";
    }
}