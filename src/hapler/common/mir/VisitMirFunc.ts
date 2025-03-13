import { MirStmt } from "../../model/mir/Mir";
import { MirFunc } from "../../model/mir/MirFunc";

export class VisitMirFunc {
    func: MirFunc;
    visitedStmts: Set<MirStmt> = new Set();

    constructor(func: MirFunc) {
        this.func = func;
    }

    static visitAll(func: MirFunc, onvisit: (a: MirStmt) => void) {
        let visitor = new VisitMirFunc(func);
        visitor.visit(onvisit);
    }
    
    visit(onvisit: (a: MirStmt) => void) {
        for (const block of this.func.blocks) {
            for (let inst of block.stmts()) {
                let instStmt = inst as MirStmt;
                this.visitedStmts.add(instStmt);
                for (let mirStmt of instStmt.uses()) {
                    this.addAndVisit(onvisit, mirStmt);
                }
                onvisit(instStmt);
            }
        }
    }

    addAndVisit(onvisit: (a: MirStmt) => void, stmt: MirStmt) {
        if (!this.visitedStmts.has(stmt)) {
            onvisit(stmt);
            this.visitedStmts.add(stmt);
        }
    }
}