import { AbcFunc } from "../../model/abc/AbcFunc";
import { AbcOp } from "../../model/abc/AbcOp";
import { Pass } from "../../core/Pass";

export class BuildCfg implements Pass<AbcFunc> {
    constructor() { }
    get name(): string {
        throw new Error("Method not implemented.");
    }
    run(func: AbcFunc) {
        let exitBlock = func.blockOf("exit")
        for (let i = 0; i < func.blocks.length - 1; i++) {
            let block = func.blocks[i];
            let nextBlock = func.blocks[i + 1];
            let inst = block.last();
            if (inst) {
                switch (inst.op) {
                    case AbcOp.JMP: {
                        let label = inst.ids[0];
                        let target = func.blockOf(label);
                        block.link(target);
                        break;
                    }
                    case AbcOp.JEQZ:
                    case AbcOp.JNEZ:
                    case AbcOp.JSTRICTEQZ:
                    case AbcOp.JNSTRICTEQZ:
                    case AbcOp.JEQNULL:
                    case AbcOp.JNENULL:
                    case AbcOp.JSTRICTEQNULL:
                    case AbcOp.JNSTRICTEQNULL:
                    case AbcOp.JEQUNDEFINED:
                    case AbcOp.JNEUNDEFINED:
                    case AbcOp.JSTRICTEQUNDEFINED:
                    case AbcOp.JNSTRICTEQUNDEFINED:
                    case AbcOp.JEQ:
                    case AbcOp.JNE:
                    case AbcOp.JSTRICTEQ:
                    case AbcOp.JNSTRICTEQ: {
                        let label = inst.ids[0];
                        let target = func.blockOf(label);
                        block.link(target);
                        block.link(nextBlock);
                        break;
                    }
                    case AbcOp.RETURN:
                    case AbcOp.RETURNUNDEFINED: {
                        block.link(exitBlock);
                        break;
                    }
                    case AbcOp.THROW:
                    case AbcOp.THROW_NOTEXISTS:
                    case AbcOp.THROW_PATTERNNONCOERCIBLE:
                    case AbcOp.THROW_DELETESUPERPROPERTY:
                    case AbcOp.THROW_CONSTASSIGNMENT: {
                        block.link(exitBlock);
                        for (let trap of func.traps) {
                            if (trap.tries.includes(block)) {
                                if (trap.catches.length > 0) {
                                    block.link(trap.catches[0]);
                                    break;
                                }
                            }
                        }
                        break;
                    }
                    case AbcOp.TRYLDGLOBALBYNAME:
                    case AbcOp.TRYSTGLOBALBYNAME:
                    case AbcOp.CALLRUNTIME_TOPROPERTYKEY:
                    case AbcOp.THROW_IFNOTOBJECT:
                    case AbcOp.THROW_UNDEFINEDIFHOLE:
                    case AbcOp.THROW_IFSUPERNOTCORRECTCALL:
                    case AbcOp.THROW_UNDEFINEDIFHOLEWITHNAME: {
                        // fallthrough
                    }
                    default: {
                        block.link(nextBlock);
                    }
                }
            } else {
                block.link(nextBlock)
            }
        }
    }
}