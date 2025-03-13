import { AbcFunc } from "../../model/abc/AbcFunc";
import { AbcOp } from "../../model/abc/AbcOp";
import { Pass } from "../../core/Pass";

export class BuildECfg implements Pass<AbcFunc> {
    constructor() { }
    get name(): string {
        throw new Error("Method not implemented.");
    }
    run(func: AbcFunc) {
        let traps = func.traps;
        for (let trap of traps) {
            let catchBlock = trap.catches[0];
            let tryBlock = trap.tries[0];
            if (catchBlock && tryBlock && !tryBlock.isLinkTo(catchBlock)) {
                tryBlock.link(catchBlock);
            }
        }
    }
}