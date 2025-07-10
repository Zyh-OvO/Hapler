import { MirFunc } from "../../../model/mir/MirFunc";
import { MirCopy, MirPhi, MirStmt, MirVar } from "../../../model/mir/Mir";
import { DebugAsserts } from "../../../utils/DebugAsserts";
import { MirFuncArg, MirFuncPass, MirFuncPassCtx } from "../FuncPass";
import Logger, { LOG_MODULE_TYPE } from '../../../../utils/logger';
import { PhiSet } from "./PhiElimination";

const logger = Logger.getLogger(LOG_MODULE_TYPE.HAPLER, 'PhiElimination');

export class PhiEliminationOneCopy implements MirFuncPass {
    private counter: number = 0;

    get name(): string {
        return "phi elimination by use one copy";
    }

    run(t: MirFunc, ctx: MirFuncPassCtx): void {
        logger.info(`Function: ${t.name}`);
        let pset = ctx.args.take(PhiSet)!;
        DebugAsserts.assert(pset !== undefined, `must have phi set ctx parameter`);

        for (let phi of pset.phis) {
            let tmp1 = new MirVar(`phi_${this.counter++}`);
            for (let [stmt, label] of phi.pairs()) {
                let stmtBlock = t.blockOf(label.value);
                DebugAsserts.assert(stmtBlock !== undefined, "stmt block is undefined");
                if (stmtBlock === undefined) {
                    logger.error("stmt block is undefined");
                    continue;
                }

                let copyStmt = new MirCopy(tmp1, stmt);
                if (stmtBlock.contains(stmt)) {
                    stmtBlock.insertAfter(stmt, copyStmt);
                } else {
                    let endStmt = stmtBlock.last();
                    if (endStmt && endStmt.isJmp) {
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
}