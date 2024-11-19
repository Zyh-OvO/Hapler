import { Order } from "../../../core/Order";
import { MirCopy, MirReg, MirStmt } from "../../../model/mir/Mir";
import { MirFunc } from "../../../model/mir/MirFunc";
import { MirFuncPassMgr, MirFuncPass } from "../FuncPass";

export class LocalNaming implements MirFuncPass {
    private tmpNum: number = 0;
    get name(): string {
        return "detach in-function used stmts";
    }
    run(t: MirFunc, ctx: MirFuncPassMgr): void {
        t.blocks.forEach(block => {
            for (let inst of block.stmts()) {
                let ins = inst as MirStmt;
                if (ins.cmpUserNum(1) == Order.GT) {
                    let tmpStmt = new MirReg(this.tmpNum + 1000);
                    this.tmpNum++;
                    let copyStmt = new MirCopy(ins, tmpStmt);
                    block.insertBefore(ins, tmpStmt);
                    block.insertAfter(ins, copyStmt);
                    tmpStmt.replaceUsers(ins);
                }
            }
        });
    }
}