import { Order } from "../../../core/Order";
import { MirCopy, MirReg, MirStmt, MirVar } from "../../../model/mir/Mir";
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
                if (ins.cmpUserNum(1).eq()) {
                    block.detach(ins);
                }
                else if (ins.cmpUserNum(2).ge()) {
                    let tmpVar = new MirVar(`local${this.tmpNum}`);
                    ins.replaceUsers(tmpVar);
                    this.tmpNum++;
                    let copyStmt = new MirCopy(tmpVar, ins);
                    block.replace(ins, copyStmt);
                }
            }
        });
    }
}