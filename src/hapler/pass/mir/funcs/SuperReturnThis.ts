import { MirFunc } from '../../../model/mir/MirFunc';
import { DebugAsserts } from '../../../utils/DebugAsserts';
import { MirFuncPass, MirFuncCtx } from '../FuncPass';
import { InstinctSet } from './FindAllInstincts';
import { MirContextSymbol, MirInstinctOp } from '../../../model/mir/MirOp';

export class SuperReturnThis implements MirFuncPass<InstinctSet> {
    get name(): string {
        return 'SuperReturnThis';
    }

    run(mfunc: MirFunc, instincts: InstinctSet): void {
        const supers = instincts.get(MirInstinctOp.SuperCallThis);
        const that = mfunc.getOrInitCtx(MirContextSymbol.This);
        for (const sct of supers) {
            sct.replaceUsers(that);
        }
    }

    pipe(obj: MirFunc, ctx: MirFuncCtx): void {
        const instincts = ctx.args.get(InstinctSet)!;
        DebugAsserts.assert(instincts !== undefined, `must have instincts ctx parameter`);
        this.run(obj, instincts);
    }
}