import { MirFunc } from '../../../model/mir/MirFunc';
import { MirBranch, MirCopy, MirPhi, MirVar } from '../../../model/mir/Mir';
import { DebugAsserts } from '../../../utils/DebugAsserts';
import { MirFuncArg, MirFuncPass, MirFuncCtx } from '../FuncPass';
import Logger, { LOG_MODULE_TYPE } from '../../../../utils/logger';

const logger = Logger.getLogger(LOG_MODULE_TYPE.HAPLER, 'PhiElimination');

export class PhiSet implements MirFuncArg {
    private phis_: Set<MirPhi>;

    constructor() {
        this.phis_ = new Set();
    }

    addPhi(phi: MirPhi) {
        this.phis_.add(phi);
    }

    get phis(): Set<MirPhi> {
        return this.phis_;
    }
}

export class PhiElimination implements MirFuncPass<PhiSet> {
    private counter: number = 0;

    get name(): string {
        return 'detach local used stmts';
    }

    run(t: MirFunc, pset: PhiSet): void {

        let uniPhis: MirPhi[] = [];

        for (let phi of pset.phis) {
            if (phi.useNum() === 1) {
                uniPhis.push(phi);
                continue;
            }
            let phiBlock = phi.block!;
            let tmp1 = new MirVar(`phi_${this.counter++}`);
            for (let use of phi.uses()) {
                let stmt = use;
                let stmtBlock = stmt.block!;
                DebugAsserts.assert(stmtBlock !== undefined, 'stmt block is undefined');
                if (stmtBlock === undefined) {
                    logger.error('stmt block is undefined');
                    continue;
                }

                let copyStmt = new MirCopy(tmp1, stmt);
                // todo: tmpStmt1 or copyStmt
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
            let tmp2 = new MirVar(`phi_${this.counter++}`);
            tmp2.block = phiBlock;
            let copyStmt = new MirCopy(tmp2, tmp1);
            phi.replaceUsers(tmp2);
            phiBlock.replaceStmt(phi, copyStmt);
        }

        for (let phi of uniPhis) {
            phi.replaceUsers(phi.useAt(0));
            phi.block!.remove(phi);
        }
    }

    pipe(func: MirFunc, ctx: MirFuncCtx): void {
        let pset = ctx.args.take(PhiSet);
        if (!pset) {
            DebugAsserts.assert(false, `must have phi set ctx parameter`);
            return;
        }
        this.run(func, pset);
    }
}