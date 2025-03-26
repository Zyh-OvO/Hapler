import { AbcFunc } from "../../model/abc/AbcFunc";
import { AbcOp } from "../../model/abc/AbcOp";
import { Pass } from "../../core/Pass";
import { AbcBlock } from "../../model/abc/AbcBlock";

export class BuildECfg implements Pass<AbcFunc, void, Map<AbcBlock, AbcBlock>> {
    constructor() { }
    get name(): string {
        throw new Error("Method not implemented.");
    }
    run(func: AbcFunc): Map<AbcBlock, AbcBlock> {
        let retMap = new Map();
        let traps = func.traps;
        for (let trap of traps) {
            let catchBlock = trap.catches[0];
            let tryBlock = trap.tries[0];
            if (catchBlock && tryBlock && !tryBlock.isLinkTo(catchBlock)) {
                retMap.set(tryBlock, catchBlock);
            }
        }
        return retMap;
    }
}