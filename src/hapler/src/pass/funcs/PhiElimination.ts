import { LinkList } from "../../core/Link";
import { Config, Pass } from "../../core/Pass";
import { ArkFunc } from "../../mir/ArkFunc";
import { MirCopy, MirPhi, MirStmt, MirVar } from "../../mir/Mir";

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

export class PhiElimination implements Pass<ArkFunc, PhiSet> {
    private counter: number = 0;

    get name(): string {
        return "detach local used stmts";
    }
    setConfig(config: Config): void {
        throw new Error("Method not implemented.");
    }
    run(t: ArkFunc, arg: PhiSet): void {
        for (let phi of arg.phis) {
            let phiBlock = phi.block!;
            let tmpStmt = new MirVar(`phi_tmp_${this.counter++}`);
            for (let element of phi.elements) {
                let stmt = element.stmt;
                let stmtBlock = element.block;
                let copyStmt = new MirCopy(tmpStmt, stmt);
                // todo: block undefined?
                stmtBlock?.stmts().insertAfter(stmt, copyStmt);
            }
            let copyStmt = new MirCopy(phi, tmpStmt);
            phiBlock.stmts().insertAfter(phi, copyStmt);
            phiBlock.stmts().remove(phi);
        }
    }
}