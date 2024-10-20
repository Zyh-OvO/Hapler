import { AbcBody, AbcFunc } from "../../abc/AbcFunc";
import { DeadDetect } from "../../common/DeadDect";
import { Config, Pass } from "../../core/Pass";

export class DeadBlocks implements Pass<AbcFunc> {
    get name(): string {
        throw new Error("Method not implemented.");
    }
    setConfig(config: Config): void {
    }
    run(t: AbcFunc) {
        // remove dead blocks
        DeadDetect.detect(t.body)
    }
}