import { MirBin, MirInstinct, MirMeta } from '../../../model/mir/Mir';
import { MirFunc } from '../../../model/mir/MirFunc';
import { MirBinOp, MirInstinctOp } from '../../../model/mir/MirOp';
import { DebugAsserts } from '../../../utils/DebugAsserts';
import { MirFuncPass, MirFuncCtx } from '../FuncPass';
import { InstinctSet } from './FindAllInstincts';

/*
* This pass eliminates the istrue and isfalse instincts.
*
* for example:
* IsTrue(a) => bin(Eq) a, true
* IsFalse(a) => bin(NotEq) a, true
*/
export class BoolElimination implements MirFuncPass {
    get name(): string {
        return 'eliminate istrue and isfalse';
    }

    run(t: MirFunc, ctx: MirFuncCtx): void {
        let instincts = ctx.args.get(InstinctSet);
        if (!instincts) {
            DebugAsserts.assert(false, `must have instincts ctx parameter`);
            return;
        }
        let isTrues: MirInstinct[] = instincts.get(MirInstinctOp.IsTrue);
        let isFalses: MirInstinct[] = instincts.get(MirInstinctOp.IsFalse);

        for (let isTrue of isTrues) {
            let acc = isTrue.useAt(0);
            let cond = new MirBin(MirBinOp.Eq, acc, MirMeta.TRUE);
            if (isTrue.block !== undefined) {
                isTrue.block.replaceStmt(isTrue, cond);
            }
            isTrue.replaceUsers(cond);
            isTrue.remove();
        }

        for (let isFalse of isFalses) {
            let acc = isFalse.useAt(0);
            let cond = new MirBin(MirBinOp.NotEq, acc, MirMeta.TRUE);
            if (isFalse.block !== undefined) {
                isFalse.block.replaceStmt(isFalse, cond);
            }
            isFalse.replaceUsers(cond);
            isFalse.remove();
        }
    }

    // pip(obj: MirFunc, ctx: MirFuncCtx): void {
    //     let instincts = ctx.args.get(InstinctSet);
    //     if (!instincts) {
    //         DebugAsserts.assert(false, `must have instincts ctx parameter`);
    //         return;
    //     }
    //     this.run(obj, instincts);
    // }
}