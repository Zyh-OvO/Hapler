import { AbcOp } from "../../model/abc/AbcOp";
import { AbcFunc } from "../../model/abc/AbcFunc";
import { AbcFuncPass } from "./AbcFuncPass";

export class InitLex implements AbcFuncPass {
    // set lex update of every block
    get name(): string {
        return "set lex update of every block";
    }
    run(func: AbcFunc): void {
        for (let block of func.blocks) {
            let update = 0;
            for (let inst of block.insts) {
                switch (inst.op) {
                    case AbcOp.NEWLEXENV:
                    case AbcOp.NEWLEXENVWITHNAME:
                    case AbcOp.WIDE_NEWLEXENV:
                    case AbcOp.WIDE_NEWLEXENVWITHNAME: {
                        update++;
                        break;
                    }
                    case AbcOp.POPLEXENV: {
                        update--;
                        break;
                    }
                    default:{
                        break;
                    }
                }
            }
            block.lexUpdate = update;
        }
    }
}