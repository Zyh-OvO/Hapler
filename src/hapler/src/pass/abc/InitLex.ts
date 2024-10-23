import { AbcFunc } from "../../abc/AbcFunc";
import { ArkOp } from "../../abc/ArkOp";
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
                    case ArkOp.NEWLEXENV:
                    case ArkOp.NEWLEXENVWITHNAME:
                    case ArkOp.WIDE_NEWLEXENV:
                    case ArkOp.WIDE_NEWLEXENVWITHNAME: {
                        update++;
                        break;
                    }
                    case ArkOp.POPLEXENV: {
                        update--;
                        break;
                    }
                }
            }
            block.lexUpdate = update;
        }
    }
}