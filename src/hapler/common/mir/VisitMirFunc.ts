import { MirStmt } from "../../model/mir/Mir";
import { MirFunc } from "../../model/mir/MirFunc";

export class VisitMirFunc {
    private func: MirFunc;
    private onvisit: (a: MirStmt) => void;
    private visitedStmts: Set<MirStmt> = new Set();

    private constructor(func: MirFunc, onvisit: (a: MirStmt) => void) {
        this.func = func;
        this.onvisit = onvisit;
    }

    static visitAll(func: MirFunc, onvisit: (a: MirStmt) => void) {
        const visitor = new VisitMirFunc(func, onvisit);
        visitor.traverse();
    }

    private traverse() {
        for (const block of this.func.blocks) {
            for (const stmt of block.stmts()) {
                this.visitRecursive(stmt as MirStmt);
            }
        }
    }

    private visitRecursive(stmt: MirStmt) {
        if (this.visitedStmts.has(stmt)) {
            return;
        }
        
        for (const usedStmt of stmt.uses()) {
            this.visitRecursive(usedStmt);
        }

        this.visitedStmts.add(stmt);
        this.onvisit(stmt);
    }
}