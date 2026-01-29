import { AbcOp } from '../../model/abc/AbcOp';
import { AbcBlock } from '../../model/abc/AbcBlock';
import { AbcFunc } from '../../model/abc/AbcFunc';
import { AbcFuncCtx, AbcFuncPass } from './AbcFuncPass';
import { DebugAsserts } from '../../utils/DebugAsserts';

export class BuildCfg implements AbcFuncPass {
    constructor() {
    }

    get name(): string {
        throw new Error('Method not implemented.');
    }

    run(func: AbcFunc) {
        for (let i = 0; i < func.blocks.length; i++) {
            let block = func.blocks[i];
            let nextBlock: AbcBlock | undefined = i >= func.blocks.length ? undefined : func.blocks[i + 1];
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
                        DebugAsserts.assert(nextBlock !== undefined, 'must have next');
                        block.link(nextBlock!);
                        break;
                    }
                    case AbcOp.RETURN:
                    case AbcOp.RETURNUNDEFINED: {
                        break;
                    }
                    case AbcOp.THROW:
                    case AbcOp.THROW_NOTEXISTS:
                    case AbcOp.THROW_PATTERNNONCOERCIBLE:
                    case AbcOp.THROW_DELETESUPERPROPERTY:
                    case AbcOp.THROW_CONSTASSIGNMENT: {
                        break;
                    }
                    case AbcOp.TRYLDGLOBALBYNAME:
                    case AbcOp.TRYSTGLOBALBYNAME:
                    case AbcOp.CALLRUNTIME_TOPROPERTYKEY:
                    case AbcOp.THROW_IFNOTOBJECT:
                    case AbcOp.THROW_UNDEFINEDIFHOLE:
                    case AbcOp.THROW_IFSUPERNOTCORRECTCALL:
                    case AbcOp.THROW_UNDEFINEDIFHOLEWITHNAME:
                    default: {
                        if (nextBlock) {
                            block.link(nextBlock);
                        }
                        break;
                    }
                }
            } else {
                if (nextBlock) {
                    block.link(nextBlock);
                }
            }
        }
    }

    pipe(obj: AbcFunc, ctx: AbcFuncCtx) {
        this.run(obj);
    }
}
