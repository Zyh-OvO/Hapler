import { Pass } from '../../core/Pass';
import { AbcFunc } from '../../model/abc/AbcFunc';
import { AnyKey, AnyMap } from '../../core/AnyMap';
import Logger, { LOG_MODULE_TYPE } from '../../../utils/logger';

const logger = Logger.getLogger(LOG_MODULE_TYPE.HAPLER, 'FuncPass');


export class AbcFuncCtx {
    private args_: AnyMap<AbcFuncArg>;
    private passes_: AnyKey<AbcFuncPass<any>>[] = [];

    constructor(passes: AnyKey<AbcFuncPass<any>>[]) {
        this.args_ = new AnyMap();
        this.passes_ = passes;
    }

    run(func: AbcFunc) {
        for (let PType of this.passes_) {
            let pass = new PType();
            const [start_s, start_ns] = process.hrtime();
            pass.pipe(func, this);
            const [end_s, end_ns] = process.hrtime();
            logger.debug(`exit pass ${PType.name} cost ${end_s - start_s}.${end_ns - start_ns}`);
        }
    }
}

export interface AbcFuncArg {
}

/**
 * Base interface for ABC function passes.
 *
 * Extends the generic Pass interface with AbcFunc as the input type.
 * Similar to MirFuncPass, this provides a common interface for all passes
 * that operate on AbcFunc objects.
 *
 * @template Ret - The return type of the pass (defaults to void)
 */
export interface AbcFuncPass<Arg = void, Ret = void> extends Pass<AbcFunc, Arg, Ret, AbcFuncCtx> {
}
