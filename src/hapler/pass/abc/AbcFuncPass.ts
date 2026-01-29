import { Pass } from '../../core/Pass';
import { AbcFunc } from '../../model/abc/AbcFunc';
import { AnyMap } from '../../core/AnyMap';
import { MirFuncArg } from '../mir/FuncPass';

export interface AbcFuncArg {
}

export class AbcFuncCtx {
    private args_: AnyMap<AbcFuncArg>;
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
