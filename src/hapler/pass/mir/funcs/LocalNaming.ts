import { MirCopy, MirDefClass, MirDefFunc, MirInstinct, MirStmt, MirVar } from "../../../model/mir/Mir";
import { MirFunc } from "../../../model/mir/MirFunc";
import { MirFuncPass, MirFuncPassCtx } from "../FuncPass";

/*
    * LocalNaming pass is used to detach in-function used statements
    * and replace statements with more than 2 users with temporary variables.
    * This helps in reducing the complexity of the function and makes it easier
    * to analyze and optimize.
*/
export class LocalNaming implements MirFuncPass {
    private tmpNum: number = 0;
    get name(): string {
        return "detach in-function used stmts";
    }
    run(t: MirFunc, ctx: MirFuncPassCtx): void {
        t.blocks.forEach(block => {
            for (let inst of block.stmts()) {
                let ins = inst as MirStmt;
                if (ins.cmpUserNum(1).eq() && !(ins instanceof MirDefClass) && !(ins instanceof MirDefFunc)) {
                    block.detach(ins);
                }
                else if (ins.cmpUserNum(2).ge()) {
                    let tmpVar = new MirVar(`local${this.tmpNum}`);
                    ins.replaceUsers(tmpVar);
                    this.tmpNum++;
                    let copyStmt = new MirCopy(tmpVar, ins);
                    block.replaceStmt(ins, copyStmt);
                }
            }
        });
    }
}