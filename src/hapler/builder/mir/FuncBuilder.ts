import { AbcBlock } from '../../model/abc/AbcBlock';
import { AbcFunc } from '../../model/abc/AbcFunc';
import { AbcProj } from '../../model/abc/AbcProj';
import { MirFunc } from '../../model/mir/MirFunc';
import { MirContext, MirLabel, MirValue, MirVar } from '../../model/mir/Mir';
import { ClassDefineArg } from '../../pass/mir/funcs/ClassDefine';
import { ReachDefArg } from '../../pass/mir/funcs/ReachDef';
import { MirFuncCtx, MirFuncPassMgr } from '../../pass/mir/FuncPass';
import { Abc2Mir, RegState, BlockState } from './Abc2Mir';
import { LexEnv, LexStack } from './LexStack';
import { GlobalCtx, ModuleBuilder } from './ModuleBuilder';
import { MirContextSymbol } from '../../model/mir/MirOp';
import { AbcModule } from '../../model/abc/AbcModule';
import { DebugAsserts } from '../../utils/DebugAsserts';
import Logger, { LOG_MODULE_TYPE } from '../../../utils/logger';
import { MirBlock } from '../../model/mir/MirBlock';
import { RPOSort } from '../../pass/abc/RPOSort';

const logger = Logger.getLogger(LOG_MODULE_TYPE.HAPLER, 'BuildMirCfg');

export class FuncBuilder {
    private moduleBuilder_: ModuleBuilder;
    private abcFunc_: AbcFunc;
    private mirFunc_: MirFunc;
    private defEnv: LexEnv;
    private classDefines_: ClassDefineArg = new ClassDefineArg();
    private funcDefines_: MirFunc[] = [];
    private mgr_: MirFuncPassMgr;
    private errCounter: number = 0;

    private constructor(moduleBuilder: ModuleBuilder, abcFunc: AbcFunc, mirFunc: MirFunc, defEnv: LexEnv, mgr: MirFuncPassMgr) {
        this.moduleBuilder_ = moduleBuilder;
        this.abcFunc_ = abcFunc;
        this.mirFunc_ = mirFunc;
        this.defEnv = defEnv;
        this.mgr_ = mgr;
        for (let block of abcFunc.blocks) {
            this.mirFunc_.addLabel(block.label, new MirLabel(block.label));
        }
    }

    static entry(moduleBuilder: ModuleBuilder, abcFunc: AbcFunc, mgr: MirFuncPassMgr) {
        let mirFunc = new MirFunc(abcFunc.name, abcFunc.id, true);
        let stack = moduleBuilder.lexStack();
        DebugAsserts.assert(stack.length() === 0, 'entry stack must be empty');
        let defEnv = stack.pushEnv(mirFunc, 0);
        return new FuncBuilder(moduleBuilder, abcFunc, mirFunc, defEnv, mgr);
    }

    static define(moduleBuilder: ModuleBuilder, abcFunc: AbcFunc, defEnv: LexEnv, mgr: MirFuncPassMgr) {
        let mirFunc = new MirFunc(abcFunc.name, abcFunc.id, false);
        return new FuncBuilder(moduleBuilder, abcFunc, mirFunc, defEnv, mgr);
    }

    id(): number {
        return this.abcFunc_.id;
    }

    regNum(): number {
        return this.abcFunc_.regNum;
    }

    paraNum(): number {
        return this.abcFunc_.paraNum;
    }

    moduleBuilder(): ModuleBuilder {
        return this.moduleBuilder_;
    }

    classDefines(): ClassDefineArg {
        return this.classDefines_;
    }

    addSubFunc(mirFunc: MirFunc) {
        this.funcDefines_.push(mirFunc);
    }

    lexStack(): LexStack {
        return this.moduleBuilder_.lexStack();
    }

    getOrInitCtx(ctxName: MirContextSymbol): MirContext {
        return this.mirFunc_.getOrInitCtx(ctxName);
    }

    getLabel(block: AbcBlock): MirLabel {
        return this.mirFunc_.labelOf(block.label)!;
    }

    abcProj(): AbcProj {
        return this.moduleBuilder_.abcProj();
    }

    abcModule(): AbcModule {
        return this.moduleBuilder_.abcModule_;
    }

    abcFunc(): AbcFunc {
        return this.abcFunc_;
    }

    mirFunc(): MirFunc {
        return this.mirFunc_;
    }

    args(): MirValue[] {
        return this.mirFunc_.args;
    }

    build(): MirFunc {
        try {
            return this.doBuild();
        } catch (e) {
            logger.error(`mir func failed at ${this.mirFunc_.name}`);
            throw e;
        }
    }

    private doBuild(): MirFunc {
        for (let i = 0; i < this.abcFunc_.paraNum - 3; i++) {
            let arg = new MirVar(`a${i}`);
            this.mirFunc_.args.push(arg);
        }
        let blockReg = this.buildBlocks();
        for (let cls of this.classDefines_.classDefines) {
            this.mirFunc_.classes.push(cls);
        }

        for (let func of this.funcDefines_) {
            this.mirFunc_.subFuncs.push(func);
        }

        let passCtx = new MirFuncCtx(this.mgr_);
        passCtx.args.set(GlobalCtx, this.moduleBuilder_.globalSym);
        passCtx.args.set(ReachDefArg, blockReg);
        passCtx.args.set(ClassDefineArg, this.classDefines_);
        passCtx.run(this.mirFunc_);

        return this.mirFunc_;
    }

    buildBlocks(): ReachDefArg {
        const order = new RPOSort().run(this.abcFunc());
        let reachDefArg = new ReachDefArg();
        // save the block's entry lexIndex
        let prevEnv = new Map<AbcBlock, LexEnv>();
        // save the block's blockRegs
        let abcBlock2regs = new Map<AbcBlock, RegState>();

        let catchEntries = new Set<AbcBlock>();
        for (let trap of this.abcFunc_.traps) {
            // get the first block of the catch
            let firstCatchBlock = trap.catches[0];
            if (firstCatchBlock) {
                catchEntries.add(firstCatchBlock);
            }
        }

        // current func frame base env
        let funcDefEnv = this.lexStack().top();
        for (let abcBlock of order.order) {
            let blockIndex = this.abcFunc_.blocks.indexOf(abcBlock);
            if (blockIndex === 0) {
                this.lexStack().resetTop(funcDefEnv!);
            } else {
                let prev = order.prevs.get(abcBlock)!;
                this.lexStack().resetTop(prevEnv.get(prev)!);
            }
            let transformer = new Abc2Mir(this, this.lexStack().top()!, blockIndex, abcBlock);

            // handle the entry block
            if (blockIndex === 0) {
                transformer.setArg(this.mirFunc_.args);
            }

            // handle the first catch block
            if (catchEntries.has(abcBlock)) {
                transformer.catchException(`%${this.mirFunc_.id}%err${this.errCounter++}`);
            }

            let ret = transformer.abc2Mir();
            abcBlock2regs.set(abcBlock, ret.regs);

            reachDefArg.addBlockState(new BlockState(ret.regs, ret.block));
            this.mirFunc_.push(ret.block);

            prevEnv.set(abcBlock, this.lexStack().top()!);
        }

        for (let [abcBlock, blockRegs] of abcBlock2regs) {
            blockRegs.prevs = abcBlock.prevs.map(v => abcBlock2regs.get(v)!);
        }

        for (const trap of this.abcFunc_.traps) {
            const catchBlock = trap.catches[0];
            if (!catchBlock) {
                continue;
            }
            const catchRegs = abcBlock2regs.get(catchBlock);
            DebugAsserts.assert(catchRegs !== undefined, `Catch block ${catchBlock.label} not found in abcBlock2regs`);
            if (!catchRegs) {
                continue;
            }

            for (const tryBlock of trap.tries) {
                const tryRegs = abcBlock2regs.get(tryBlock);
                DebugAsserts.assert(tryRegs !== undefined, `Try block ${tryBlock.label} not found in abcBlock2regs`);
                if (tryRegs && !catchRegs.prevs.includes(tryRegs)) {
                    catchRegs.prevs.push(tryRegs);
                }
            }
        }

        this.buildCfg();
        this.buildTraps();
        return reachDefArg;
    }

    // defFuncBySign(sign: string, index: LexEnv): MirFunc {
    //     let sub = this.abcProj().findFuncBySign(sign)!;
    //     DebugAsserts.assert(sub !== undefined, `sub func ${sign} not found`);
    //     return this.defFunc(sub, index);
    // }

    defFuncById(id: number, index: LexEnv): MirFunc {
        let sub = this.abcProj().findFuncById(id)!;
        DebugAsserts.assert(sub !== undefined, `sub func ${id} not found`);
        return this.defFunc(sub, index);
    }

    private defFunc(sub: AbcFunc, index: LexEnv): MirFunc {
        let top = this.lexStack().top()!;
        let builder = FuncBuilder.define(this.moduleBuilder_, sub, index, this.mgr_);
        let subFunc = builder.build();
        subFunc.parent = this.mirFunc_;
        this.lexStack().resetTop(top);
        return subFunc;
    }

    private buildCfg() {
        for (let mirBlock of this.mirFunc_.blocks) {
            logger.debug(`${this.mirFunc_.name} have ${mirBlock.label}`);
        }
        for (let abcBlock of this.abcFunc_.blocks) {
            logger.debug(`buildCfg ${this.mirFunc_.name} ${abcBlock.label}`);
            let mirBlock = this.mirFunc_.blockOf(abcBlock.label)!;
            DebugAsserts.assert(mirBlock !== undefined, `Mir block for ${abcBlock.label} not found`);
            let mirPrevs = abcBlock.prevs.map(v => this.mirFunc_.blockOf(v.label)!);
            let mirNexts = abcBlock.nexts.map(v => this.mirFunc_.blockOf(v.label)!);
            mirBlock.prevs = mirPrevs;
            mirBlock.nexts = mirNexts;
        }
    }

    private buildTraps() {
        for (let trap of this.abcFunc_.traps) {
            let tries: MirBlock[] = [];
            for (let tryBlock of trap.tries) {
                let mirBlock = this.mirFunc_.blockOf(tryBlock.label);
                DebugAsserts.assert(mirBlock !== undefined, `Mir block for try ${tryBlock.label} not found`);
                tries.push(mirBlock!);
            }
            let catches: MirBlock[] = [];
            for (let catchBlock of trap.catches) {
                let mirBlock = this.mirFunc_.blockOf(catchBlock.label);
                DebugAsserts.assert(mirBlock !== undefined, `Mir block for catch ${catchBlock.label} not found`);
                catches.push(mirBlock!);
            }
            this.mirFunc_.addTrap(trap.exception, tries, catches);
        }
    }
}
