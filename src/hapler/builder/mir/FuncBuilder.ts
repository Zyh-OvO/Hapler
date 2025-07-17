import { AbcBlock } from "../../model/abc/AbcBlock";
import { AbcFunc } from "../../model/abc/AbcFunc";
import { AbcProj } from "../../model/abc/AbcProj";
import { MirFunc } from "../../model/mir/MirFunc";
import { MirContext, MirDefFunc, MirLabel, MirValue, MirVar } from "../../model/mir/Mir";
import { ClassDefineArg } from "../../pass/mir/funcs/ClassDefine";
import { ReachDefArg } from "../../pass/mir/funcs/ReachDef";
import { MirFuncPassCtx, MirFuncPassMgr } from "../../pass/mir/FuncPass";
import { Abc2Mir, BlockRegs, BuildBlockResult } from "./Abc2Mir";
import { LexStack } from "./LexStack";
import { ModuleBuilder } from "./ModuleBuilder";
import { MirContextSymbol } from "../../model/mir/MirOp";
import { AbcModule } from "../../model/abc/AbcModule";
import { DebugAsserts } from "../../utils/DebugAsserts";
import Logger, { LOG_MODULE_TYPE } from '../../../utils/logger';
import { BuildECfg } from "../../pass/abc/BuildECfg";
import { MirBlock } from "../../model/mir/MirBlock";

const logger = Logger.getLogger(LOG_MODULE_TYPE.HAPLER, 'BuildMirCfg');

class FuncLabels {
    private Block2Label: Map<string, MirLabel>;

    constructor(abcFunc: AbcFunc) {
        this.Block2Label = new Map();
        for (let block of abcFunc.blocks) {
            this.Block2Label.set(block.label, new MirLabel(block.label));
        }
    }

    getLabel(block: AbcBlock): MirLabel {
        return this.Block2Label.get(block.label)!;
    }
}

export class FuncBuilder {
    private moduleBuilder_: ModuleBuilder;
    private abcFunc_: AbcFunc;
    private mirFunc_: MirFunc;
    private defIndex: number;
    private classDefines_: ClassDefineArg = new ClassDefineArg();
    private funcDefines_: MirDefFunc[] = [];
    private mgr_: MirFuncPassMgr;
    private errCounter: number = 0;

    constructor(moduleBuilder: ModuleBuilder, abcFunc: AbcFunc, defIndex: number, mgr: MirFuncPassMgr) {
        this.moduleBuilder_ = moduleBuilder;
        this.abcFunc_ = abcFunc;
        this.defIndex = defIndex;
        this.mgr_ = mgr;
        this.mirFunc_ = new MirFunc(abcFunc.name, abcFunc.id);
        this.mirFunc_.args = [this.getOrInitCtx(MirContextSymbol.FunctionObject), this.getOrInitCtx(MirContextSymbol.NewTarget), this.getOrInitCtx(MirContextSymbol.This)];
        for (let block of abcFunc.blocks) {
            this.mirFunc_.addLabel(block.label, new MirLabel(block.label));
        }
    }
    id(): number {
        return this.abcFunc_.id;
    }
    regNum(): number {
        return this.abcFunc_.regNum;
    }
    paraNum(): number {
        return this.abcFunc_.paraNum
    }

    moduleBuilder(): ModuleBuilder {
        return this.moduleBuilder_;
    }

    classDefines(): ClassDefineArg {
        return this.classDefines_;
    }

    addSubFunc(mirDefFunc: MirDefFunc) {
        this.funcDefines_.push(mirDefFunc);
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
        for (let i = 0; i < this.abcFunc_.paraNum - 3; i++) {
            let arg = new MirVar(`a${i}`);
            this.mirFunc_.args.push(arg);
        }
        let blockReg = this.buildBlocks();
        for (let cls of this.classDefines_.classDefines) {
            this.mirFunc_.classes.push(cls.mirClass);
        }

        for (let func of this.funcDefines_) {
            this.mirFunc_.subFuncs.push(func.mirFunc);
        }

        let passCtx = new MirFuncPassCtx(this.mgr_);
        passCtx.args.set(ReachDefArg, blockReg);
        passCtx.args.set(ClassDefineArg, this.classDefines_);
        passCtx.run(this.mirFunc_);

        return this.mirFunc_;
    }

    buildBlocks(): ReachDefArg {
        let eMap = new BuildECfg().run(this.abcFunc_);
        let reachDefArg = new ReachDefArg();

        let visited = new Set<AbcBlock>();
        let vsStack = [this.abcFunc_.blockOf("entry")];
        // save the block's entry lexIndex
        let entryLexIndex = new Map<AbcBlock, number>();
        // save the block's blockRegs
        let abcBlock2regs = new Map<AbcBlock, BlockRegs>();

        let firstCatchBlocks = new Set<AbcBlock>();
        for (let trap of this.abcFunc_.traps) {
            // get the first block of the catch
            let firstCatchBlock = trap.catches[0];
            if (firstCatchBlock) {
                firstCatchBlocks.add(firstCatchBlock);
            }
        }

        entryLexIndex.set(this.abcFunc_.blockOf("entry"), this.lexStack().currentTop());

        while (vsStack.length > 0) {
            let abcBlock = vsStack.pop()!;
            if (visited.has(abcBlock)) {
                continue;
            }
            visited.add(abcBlock);
            this.lexStack().resetTop(entryLexIndex.get(abcBlock)!);

            let blockIndex = this.abcFunc_.blocks.indexOf(abcBlock);
            let lexIndex = this.defIndex + abcBlock.index;
            let transformer = new Abc2Mir(this, lexIndex, blockIndex, abcBlock);

            // handle the entry block
            if (blockIndex === 0) {
                transformer.setArg(this.mirFunc_.args);
            }

            // handle the first catch block
            if (firstCatchBlocks.has(abcBlock)) {
                transformer.setError(`%${this.mirFunc_.id}%err${this.errCounter++}`);
            }

            let ret = transformer.abc2Mir();
            abcBlock2regs.set(abcBlock, ret.regs);

            reachDefArg.addBlockReg(new BuildBlockResult(ret.regs, ret.block));
            this.mirFunc_.push(ret.block);

            let allNexts = [...abcBlock.nexts];
            // if the block is a try block, add the first catch block to the nexts
            if (eMap.has(abcBlock)) {
                allNexts.push(...eMap.get(abcBlock)!);
            }

            for (let next of allNexts) {
                if (!visited.has(next)) {
                    vsStack.push(next);
                    entryLexIndex.set(next, this.lexStack().currentTop());
                }
            }
        }

        for (let [abcBlock, blockRegs] of abcBlock2regs) {
            blockRegs.prevs = abcBlock.prevs.map((v) => abcBlock2regs.get(v)!);
        }

        for (let [tryBlock, catchBlocks] of eMap) {
            let tryRegs = abcBlock2regs.get(tryBlock)!;
            for (let catchBlock of catchBlocks) {
                let catchRegs = abcBlock2regs.get(catchBlock)!;
                DebugAsserts.assert(catchRegs !== undefined, `Catch block ${catchBlock.label} not found in abcBlock2regs`);
                if (!catchRegs.prevs.includes(tryRegs)) {
                    catchRegs.prevs.push(tryRegs);
                }
            }
        }

        this.buildCfg();
        this.buildTraps();
        return reachDefArg;
    }

    defFuncBySign(sign: string, index: number): MirFunc {
        let sub = this.abcProj().findFuncBySign(sign)!;
        DebugAsserts.assert(sub !== undefined, `sub func ${sign} not found`);
        return this.defFunc(sub, index);
    }

    defFuncByName(name: string, index: number): MirFunc {
        let sub = this.abcProj().findFuncByName(name)!;
        DebugAsserts.assert(sub !== undefined, `sub func ${name} not found`);
        return this.defFunc(sub, index);
    }

    private defFunc(sub: AbcFunc, index: number): MirFunc {
        let top = this.lexStack().currentTop();
        let builder = new FuncBuilder(this.moduleBuilder_, sub, index, this.mgr_);
        builder.build();
        this.lexStack().resetTop(top);
        return builder.mirFunc_;
    }

    private buildCfg() {
        for (let mirBlock of this.mirFunc_.blocks) {
            logger.info(`${this.mirFunc_.name} have ${mirBlock.label}`);
        }
        for (let abcBlock of this.abcFunc_.blocks) {
            logger.info(`buildCfg ${this.mirFunc_.name} ${abcBlock.label}`);
            let mirBlock = this.mirFunc_.blockOf(abcBlock.label)!;
            DebugAsserts.assert(mirBlock !== undefined, `Mir block for ${abcBlock.label} not found`);
            let mirPrevs = abcBlock.prevs.map((v) => this.mirFunc_.blockOf(v.label)!);
            let mirNexts = abcBlock.nexts.map((v) => this.mirFunc_.blockOf(v.label)!);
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