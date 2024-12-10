import { MirStmt } from "../../model/mir/Mir";
import { MirFunc } from "../../model/mir/MirFunc";

export class VisitMirFunc {
    func: MirFunc;
    visitedStmts: Set<MirStmt> = new Set();
    constructor(func: MirFunc){
        this.func = func;
    }
    visit(onvisit:(a:MirStmt)=>void){
        for (const block of this.func.blocks) {
            for (let inst of block.stmts()) {
                let instStmt = inst as MirStmt;
                this.addAndVisit(onvisit, instStmt);
                for (let mirStmt of instStmt.uses()) {
                    this.addAndVisit(onvisit, mirStmt);
                }
            }
        }
    }
    addAndVisit(onvisit:(a:MirStmt)=>void, stmt:MirStmt){
        if(!this.visitedStmts.has(stmt)){
            onvisit(stmt);
            this.visitedStmts.add(stmt);
        }
    }
}