import { AbcBlock } from '../../model/abc/AbcBlock';
import { AbcFunc } from '../../model/abc/AbcFunc';
import { AbcFuncCtx, AbcFuncPass } from './AbcFuncPass';

export class ExceptCFG implements AbcFuncPass<Map<AbcBlock, Set<AbcBlock>>> {
    constructor() {
    }

    get name(): string {
        return 'Build Exception CFG';
    }

    run(func: AbcFunc): Map<AbcBlock, Set<AbcBlock>> {
        let retMap = new Map<AbcBlock, Set<AbcBlock>>();
        for (let trap of func.traps) {
            let catchBlock = trap.catches[0];
            let tryBlock = trap.tries[0];
            if (catchBlock && tryBlock && !tryBlock.isLinkTo(catchBlock)) {
                (retMap.get(tryBlock) ?? retMap.set(tryBlock, new Set()).get(tryBlock)!).add(catchBlock);
            }
        }
        return retMap;
    }

    pipe(obj: AbcFunc, ctx: AbcFuncCtx) {
        this.run(obj);
    }
}
