import { Order } from "../../../core/Order";
import { Config, Pass } from "../../../core/Pass";
import { MirNum, MirStmt, MirStr } from "../../../model/mir/Mir";
import { MirFunc } from "../../../model/mir/MirFunc";
import { MirFuncPass } from "../FuncPass";

export class BlockNaming implements MirFuncPass {
    get name(): string {
        return "detach in-block used stmts";
    }
    run(t: MirFunc): void {
        for (let block of t.blocks) {
            for (let stmt of block.stmts()) {
                if (stmt instanceof MirNum || stmt instanceof MirStr) {                    
                    if (stmt.cmpUserNum(2) == Order.LT) {
                        block.detach(stmt);
                    }
                }
            }
        }
    }
}