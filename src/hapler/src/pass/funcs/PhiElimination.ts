import { LinkList } from "../../core/Link";
import { Config, Pass } from "../../core/Pass";
import { MirFunc } from "../../mir/MirFunc";
import { MirCopy, MirPhi, MirStmt, MirVar } from "../../mir/Mir";
import { DebugAsserts } from "../../utils/DebugAsserts";

export class PhiSet {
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

export class PhiElimination implements Pass<MirFunc, PhiSet> {
    private counter: number = 0;

    get name(): string {
        return "detach local used stmts";
    }
    setConfig(config: Config): void {
        throw new Error("Method not implemented.");
    }
    run(t: MirFunc, arg: PhiSet): void {
        for (let phi of arg.phis) {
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