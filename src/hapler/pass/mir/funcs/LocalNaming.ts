import { MirBin, MirCopy, MirDefClass, MirDefFunc, MirGet, MirStmt, MirUni, MirValue, MirVar } from "../../../model/mir/Mir";
import { MirBlock } from "../../../model/mir/MirBlock";
import { MirFunc } from "../../../model/mir/MirFunc";
import { MirFuncPass, MirFuncCtx } from "../FuncPass";

/*
    * LocalNaming pass is used to detach in-function used statements
    * and replace statements with more than 2 users with temporary variables.
    * This helps in reducing the complexity of the function and makes it easier
    * to analyze and optimize.
*/
const detachableMir = [
    MirValue,
    MirDefFunc,
    MirDefClass,
];

const mayDetachableMir = [
    MirUni,
    MirBin,
    MirGet,
];

export class LocalNaming implements MirFuncPass {
    private tmpNum: number = 0;

    get name(): string {
        return "detach in-function used stmts";
    }

    run(t: MirFunc): void {
        t.blocks.forEach(block => {
            for (let stmtLink of block.stmts()) {
                let stmt = stmtLink as MirStmt;
                if (stmt.cmpUserNum(1).eq()) {
                    this.handleDetach(stmt, block);
                } else if (stmt.cmpUserNum(2).ge()) {
                    this.toLocal(stmt, block);
                }
            }
        });
    }

    private handleDetach(stmt: MirStmt, block: MirBlock) {
        if (this.isDetachable(stmt)) {
            block.detach(stmt);
        } else {
            this.toLocal(stmt, block);
        }
    }

    private isDetachable(stmt: MirStmt): boolean {
        if (detachableMir.some(m => stmt instanceof m)) {
            return true;
        }
        if (mayDetachableMir.some(m => stmt instanceof m)) {
            for (const use of stmt.useList()) {
                if (!this.isDetachable(use)) {
                    return false;
                }
            }
            return true;
        }
        return false;
    }

    private toLocal(stmt: MirStmt, block: MirBlock) {
        // don't need make var to const & symbol
        if((detachableMir.some(m => stmt instanceof m))){
            return
        }
        let tmpVar = new MirVar(`%%${this.tmpNum++}`);
        stmt.replaceUsers(tmpVar);
        let copyStmt = new MirCopy(tmpVar, stmt);
        block.replaceStmt(stmt, copyStmt);
    }
    pipe(func: MirFunc, ctx: MirFuncCtx): void {
        // LocalNaming doesn't require additional parameters
        this.run(func);
    }
}