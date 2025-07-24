import { MirCopy, MirDefClass, MirDefFunc, MirInstinct, MirNum, MirStmt, MirStr, MirVar } from "../../../model/mir/Mir";
import { MirBlock } from "../../../model/mir/MirBlock";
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
                if (ins.cmpUserNum(1).eq()) {
                    this.mayDetach(ins, block);
                }
                else if (ins.cmpUserNum(2).ge()) {
                    let tmpVar = new MirVar(`local${this.tmpNum++}`);
                    ins.replaceUsers(tmpVar);
                    let copyStmt = new MirCopy(tmpVar, ins);
                    block.replaceStmt(ins, copyStmt);
                }
            }
        });
    }

    private mayDetach(inst: MirStmt, block: MirBlock) {
        if (inst instanceof MirStr || inst instanceof MirNum || inst instanceof MirVar) {
            block.detach(inst);
        } else {
            let tmpVar = new MirVar(`local${this.tmpNum++}`);
            inst.replaceUsers(tmpVar);
            let copyStmt = new MirCopy(tmpVar, inst);
            block.replaceStmt(inst, copyStmt);
        }
    }
}