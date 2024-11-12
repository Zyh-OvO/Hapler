import { LinkList } from "../../../core/Link";
import { Config, Pass } from "../../../core/Pass";
import { MirFunc } from "../../../model/mir/MirFunc";
import { MirCopy, MirPhi, MirStmt, MirVar } from "../../../model/mir/Mir";
import { DebugAsserts } from "../../../utils/DebugAsserts";
import { MirFuncArg, MirFuncPassMgr, MirFuncPass } from "../FuncPass";
import { Asserts } from "../../../utils/Asserts";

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

export class PhiElimination implements MirFuncPass {
    private counter: number = 0;

    get name(): string {
        return "detach local used stmts";
    }

    run(t: MirFunc, ctx: MirFuncPassMgr): void {
        let pset = ctx.args.take(PhiSet);
        if (!pset) {
            DebugAsserts.assert(false, `must have phi set ctx parameter`);
            return;
        }
        for (let phi of pset.phis) {
            let phiBlock = phi.block!;
            let tmp1 = new MirVar(`phi_tmp_${this.counter++}`);
            for (let use of phi.uses()) {
                let stmt = use.use as MirStmt;
                let stmtBlock = stmt.block!;
                DebugAsserts.assert(stmtBlock !== undefined, "stmt block is undefined");
                let copyStmt = new MirCopy(tmp1, stmt);
                // todo: tmpStmt1 or copyStmt
                if (stmtBlock.stmts().contains(stmt)) {
                    stmtBlock.stmts().replace(stmt, copyStmt);
                } else {
                    let endStmt = stmtBlock.last();
                    if (endStmt && endStmt.isJmp) {
                        stmtBlock.stmts().insertBefore(endStmt, copyStmt);
                    } else {
                        stmtBlock.stmts().append(copyStmt);
                    }
                }
            }
            let tmp2 = new MirVar(`phi_tmp_${this.counter++}`);
            let copyStmt = new MirCopy(tmp2, tmp1);
            phi.replaceUsers(tmp2);
            phiBlock.stmts().replace(phi, copyStmt);
        }
    }
}