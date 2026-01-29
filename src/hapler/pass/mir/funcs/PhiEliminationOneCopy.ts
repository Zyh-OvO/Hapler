import { MirFunc } from '../../../model/mir/MirFunc';
import { MirBranch, MirCopy, MirVar } from '../../../model/mir/Mir';
import { DebugAsserts } from '../../../utils/DebugAsserts';
import { MirFuncPass, MirFuncCtx } from '../FuncPass';
import Logger, { LOG_MODULE_TYPE } from '../../../../utils/logger';
import { PhiSet } from './PhiElimination';
import { PHI_VAR_PREFIX } from '../../../common/Const';

const logger = Logger.getLogger(LOG_MODULE_TYPE.HAPLER, 'PhiElimination');

export class PhiEliminationOneCopy implements MirFuncPass<PhiSet> {
    private counter: number = 0;

    get name(): string {
        return 'phi elimination by use one copy';
    }

    run(t: MirFunc, pset: PhiSet): void {
        logger.debug(`Function: ${t.name}`);
        for (let phi of pset.phis) {
            let tmp1 = new MirVar(`${PHI_VAR_PREFIX}${this.counter++}`);
            for (let [stmt, label] of phi.pairs()) {
                let stmtBlock = t.blockOf(label.value);
                DebugAsserts.assert(stmtBlock !== undefined, 'stmt block is undefined');
                if (stmtBlock === undefined) {
                    logger.error('stmt block is undefined');
                    continue;
                }

                let copyStmt = new MirCopy(tmp1, stmt);
                if (stmtBlock.contains(stmt)) {
                    stmtBlock.insertAfter(stmt, copyStmt);
                } else {
                    let endStmt = stmtBlock.last();
                    if (endStmt && endStmt instanceof MirBranch) {
                        stmtBlock.insertBefore(endStmt, copyStmt);
                    } else {
                        stmtBlock.push(copyStmt);
                    }
                }
            }
            phi.replaceUsers(tmp1);
            phi.remove();
        }
    }

    pipe(obj: MirFunc, ctx: MirFuncCtx): void {
        logger.debug(`Function: ${obj.name}`);
        let pset = ctx.args.take(PhiSet)!;
        DebugAsserts.assert(pset !== undefined, `must have phi set ctx parameter`);
        this.run(obj, pset);
    }
}
