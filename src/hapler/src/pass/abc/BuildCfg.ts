import { AbcFunc } from "../../abc/AbcFunc";
import { ArkOp } from "../../abc/ArkOp";
import { Config, Pass } from "../../core/Pass";

export class BuildCfg implements Pass<AbcFunc> {
    constructor() { }
    get name(): string {
        throw new Error("Method not implemented.");
    }
    setConfig(config: Config): void {
    }
    run(func: AbcFunc) {
        let exitBlock = func.blockOf("exit")
        for (let i = 0; i < func.blocks.length - 1; i++) {
            let block = func.blocks[i];
            let nextBlock = func.blocks[i + 1];
            let inst = block.last();
            if (inst) {
                switch (inst.op) {
                    case ArkOp.JMP: {
                        let label = inst.ids[0];
                        let target = func.blockOf(label);
                        block.link(target);
                        break;
                    }
                    case ArkOp.JEQZ:
                    case ArkOp.JNEZ:
                    case ArkOp.JSTRICTEQZ:
                    case ArkOp.JNSTRICTEQZ:
                    case ArkOp.JEQNULL:
                    case ArkOp.JNENULL:
                    case ArkOp.JSTRICTEQNULL:
                    case ArkOp.JNSTRICTEQNULL:
                    case ArkOp.JEQUNDEFINED:
                    case ArkOp.JNEUNDEFINED:
                    case ArkOp.JSTRICTEQUNDEFINED:
                    case ArkOp.JNSTRICTEQUNDEFINED:
                    case ArkOp.JEQ:
                    case ArkOp.JNE:
                    case ArkOp.JSTRICTEQ:
                    case ArkOp.JNSTRICTEQ: {
                        block.link(nextBlock);
                        let label = inst.ids[0];
                        let target = func.blockOf(label);
                        block.link(target);
                        break;
                    }
                    case ArkOp.RETURN:
                    case ArkOp.RETURNUNDEFINED: {
                        block.link(exitBlock);
                        break;
                    }
                    case ArkOp.THROW:
                    case ArkOp.THROW_NOTEXISTS:
                    case ArkOp.THROW_PATTERNNONCOERCIBLE:
                    case ArkOp.THROW_DELETESUPERPROPERTY:
                    case ArkOp.THROW_CONSTASSIGNMENT: {
                        block.link(exitBlock);
                        for(let trap of func.traps){
                            if(trap.tries.includes(block)){
                                if(trap.catches.length > 0){
                                    block.link(trap.catches[0]);
                                }
                            }
                        }
                        break;
                    }
                    case ArkOp.TRYLDGLOBALBYNAME:
                    case ArkOp.TRYSTGLOBALBYNAME:
                    case ArkOp.CALLRUNTIME_TOPROPERTYKEY:
                    case ArkOp.THROW_IFNOTOBJECT:
                    case ArkOp.THROW_UNDEFINEDIFHOLE:
                    case ArkOp.THROW_IFSUPERNOTCORRECTCALL:
                    case ArkOp.THROW_UNDEFINEDIFHOLEWITHNAME: {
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