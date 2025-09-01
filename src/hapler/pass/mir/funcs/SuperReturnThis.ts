import { MirFunc } from '../../../model/mir/MirFunc';
import { DebugAsserts } from '../../../utils/DebugAsserts';
import { MirFuncPass, MirFuncPassCtx } from '../FuncPass';
import { InstinctSet } from './FindAllInstincts';
import { MirContextSymbol, MirInstinctOp } from '../../../model/mir/MirOp';

export class SuperReturnThis implements MirFuncPass {
    get name(): string {
        return 'SuperReturnThis';
    }

    run(mfunc: MirFunc, ctx: MirFuncPassCtx): void {
        const instincts = ctx.args.get(InstinctSet)!;
        DebugAsserts.assert(instincts !== undefined, `must have instincts ctx parameter`);

        const supers = instincts.get(MirInstinctOp.SuperCallThis);
        const that = mfunc.getOrInitCtx(MirContextSymbol.This);
        for (const sct of supers) {
            sct.replaceUsers(that);
        }
    }
}