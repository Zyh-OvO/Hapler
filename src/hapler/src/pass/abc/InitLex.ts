import { AbcFunc } from "../../model/abc/AbcFunc";
import { AbcOp } from "../../model/abc/AbcOp";
import { Config, Pass } from "../../core/Pass";

export class InitLex implements Pass<AbcFunc> {
    // set lex update of every block
    get name(): string {
        throw new Error("Method not implemented.");
    }
    setConfig(config: Config): void {
        throw new Error("Method not implemented.");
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
                }
            }
            block.lexUpdate = update;
        }
    }
}