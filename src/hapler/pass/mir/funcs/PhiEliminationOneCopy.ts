import { MirFunc } from "../../../model/mir/MirFunc";
import { MirCopy, MirPhi, MirVar } from "../../../model/mir/Mir";
import { DebugAsserts } from "../../../utils/DebugAsserts";
import { MirFuncArg, MirFuncPass, MirFuncPassCtx } from "../FuncPass";
import Logger, { LOG_MODULE_TYPE } from '../../../utils/logger';
import { PhiSet } from "./PhiElimination";

const logger = Logger.getLogger(LOG_MODULE_TYPE.ABC2ARKIR, 'PhiElimination');

export class PhiEliminationOneCopy implements MirFuncPass {
    private counter: number = 0;

    get name(): string {
        return "phi elimination by use one copy";
    }

    run(t: MirFunc, ctx: MirFuncPassCtx): void {
        logger.info(`Function: ${t.name}`);
        let pset = ctx.args.take(PhiSet);
        if (!pset) {
            DebugAsserts.assert(false, `must have phi set ctx parameter`);
            return;
        }

        let uniPhis: MirPhi[] = [];

        for (let phi of pset.phis) {
            if (phi.useNum() === 1) {
                uniPhis.push(phi);
                continue;
            }
            let phiBlock = phi.block!;
            let tmp1 = new MirVar(`phi_${this.counter++}`);
            tmp1.block = phiBlock;
            for (let use of phi.uses()) {
                let stmt = use;
                let stmtBlock = stmt.block!;
                DebugAsserts.assert(stmtBlock !== undefined, "stmt block is undefined");
                if (stmtBlock === undefined) {
                    logger.error("stmt block is undefined");
                    continue;
                }

                let copyStmt = new MirCopy(tmp1, stmt);
                // todo: tmpStmt1 or copyStmt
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
            phiBlock.remove(phi);
        }

        for (let phi of uniPhis) {
            phi.replaceUsers(phi.useAt(0));
            phi.block!.remove(phi);
        }
    }
}