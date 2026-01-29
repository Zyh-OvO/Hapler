import { AbcBlock } from '../../model/abc/AbcBlock';
import { AbcFunc } from '../../model/abc/AbcFunc';
import { AbcFuncCtx, AbcFuncPass } from './AbcFuncPass';

export class RegFlowGraph implements AbcFuncPass<Map<AbcBlock, Set<AbcBlock>>> {
    constructor() {
    }

    get name(): string {
        return 'reg flow graph';
    }

    run(func: AbcFunc): Map<AbcBlock, Set<AbcBlock>> {
        let retMap = new Map<AbcBlock, Set<AbcBlock>>();
        for (let trap of func.traps) {
            let catchBlock = trap.catches[0];
            const ix = trap.tries.length > 2 ? trap.tries.length - 1 : 0;
            let tryBlock = trap.tries[ix];
            if (catchBlock && tryBlock && !tryBlock.isLinkTo(catchBlock)) {
                (retMap.get(tryBlock) ?? retMap.set(tryBlock, new Set<AbcBlock>()).get(tryBlock)!).add(catchBlock);
            }
        }
        return retMap;
    }

    pipe(obj: AbcFunc, ctx: AbcFuncCtx) {
        this.run(obj);
    }
}