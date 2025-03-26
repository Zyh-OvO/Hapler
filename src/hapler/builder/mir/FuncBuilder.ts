import { AbcBlock } from "../../model/abc/AbcBlock";
import { AbcFunc } from "../../model/abc/AbcFunc";
import { AbcProj } from "../../model/abc/AbcProj";
import { MirFunc } from "../../model/mir/MirFunc";
import { MirCond, MirContext, MirDefFunc, MirGoto, MirLabel, MirRet, MirThrow, MirValue, MirVar } from "../../model/mir/Mir";
import { ClassDefineArg } from "../../pass/mir/funcs/ClassDefine";
import { ReachDefArg } from "../../pass/mir/funcs/ReachDef";
import { MirFuncPassCtx, MirFuncPassMgr } from "../../pass/mir/FuncPass";
import { Abc2Mir, BuildBlock } from "./Abc2Mir";
import { LexStack } from "./LexStack";
import { ModuleBuilder } from "./ModuleBuilder";
import { MirContextSymbol } from "../../model/mir/MirOp";
import { AbcModule } from "../../model/abc/AbcModule";
import { DebugAsserts } from "../../utils/DebugAsserts";
import Logger, { LOG_MODULE_TYPE } from '../../utils/logger';
import { BuildECfg } from "../../pass/abc/BuildECfg";

const logger = Logger.getLogger(LOG_MODULE_TYPE.ABC2ARKIR, 'BuildMirCfg');

class FuncLabels {
    private Block2Label: Map<AbcBlock, MirLabel>;

    constructor() {
        this.Block2Label = new Map();
    }

    getOrInit(block: AbcBlock): MirLabel {
        if (!this.Block2Label.has(block)) {
            this.Block2Label.set(block, new MirLabel(block.label));
        }
        return this.Block2Label.get(block)!;
    }
}

export class FuncBuilder {
    private moduleBuilder_: ModuleBuilder;
    private abcFunc_: AbcFunc;
    private mirFunc_: MirFunc;
    private defIndex: number;
    private labels_ = new FuncLabels();
    private classDefines_: ClassDefineArg = new ClassDefineArg();
    private funcDefines_: MirDefFunc[] = [];
    private mgr_: MirFuncPassMgr;

    constructor(moduleBuilder: ModuleBuilder, func: AbcFunc, defIndex: number, mgr: MirFuncPassMgr) {
        this.moduleBuilder_ = moduleBuilder;
        this.abcFunc_ = func;
        this.defIndex = defIndex;
        this.mgr_ = mgr;
        this.mirFunc_ = new MirFunc(func.name, func.id);
        this.mirFunc_.args = [this.getOrInitCtx(MirContextSymbol.FunctionObject), this.getOrInitCtx(MirContextSymbol.NewTarget), this.getOrInitCtx(MirContextSymbol.This)];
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

    labels(): FuncLabels {
        return this.labels_;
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

    abcProj(): AbcProj {
        return this.moduleBuilder_.abcProj();
    }

    abcModule(): AbcModule {
        return this.moduleBuilder_.abcModule_;
    }

    abcFunc(): AbcFunc {
        return this.abcFunc_;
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
        let blockReg = new ReachDefArg();

        let visited = new Set<AbcBlock>();
        let vsStack = [this.abcFunc_.blockOf("entry")];
        let preTop = new Map<AbcBlock, number>();

        preTop.set(this.abcFunc_.blockOf("entry"), this.lexStack().currentTop());

        while (vsStack.length > 0) {
            let abcBlock = vsStack.pop()!;
            let blockIndex = this.abcFunc_.blocks.indexOf(abcBlock);
            if (visited.has(abcBlock)) {
                continue;
            }

            visited.add(abcBlock);
            this.lexStack().resetTop(preTop.get(abcBlock)!);

            let ret;
            let lexIndex = this.defIndex + abcBlock.index;
            if (blockIndex === 0) {
                let transformer = new Abc2Mir(this, lexIndex);
                ret = transformer.setArg(abcBlock, this.mirFunc_.args);
            } else {
                let transformer = new Abc2Mir(this, lexIndex);
                ret = transformer.abc2Mir(blockIndex, abcBlock);
            }
            blockReg.addBlockReg(new BuildBlock(ret.regs, ret.block));
            this.mirFunc_.push(ret.block);

            let allNexts = [...abcBlock.nexts];
            if(eMap.has(abcBlock)) {
                allNexts.push(eMap.get(abcBlock)!);
            }

            for (let next of allNexts) {
                if (!visited.has(next)) {
                    vsStack.push(next);
                    preTop.set(next, this.lexStack().currentTop());
                }
            }
        }

        this.buildCfg();
        return blockReg;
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
            let mirBlock = this.mirFunc_.blockOf(abcBlock.label);
            let mirPrevs = abcBlock.prevs.map((v) => this.mirFunc_.blockOf(v.label));
            let mirNexts = abcBlock.nexts.map((v) => this.mirFunc_.blockOf(v.label));
            mirBlock.prevs = mirPrevs;
            mirBlock.nexts = mirNexts;
        }
    }

    // private buildCfg() {
    //     logger.info(`buildCfg ${this.mirFunc_.name}`);
    //     let exitBlock = this.mirFunc_.blockOf("exit")
    //     for (let i = 0; i < this.mirFunc_.blocks.length - 1; i++) {
    //         let block = this.mirFunc_.blocks[i];
    //         let nextBlock = this.mirFunc_.blocks[i + 1];
    //         let stmt = block.last();
    //         if (stmt) {
    //             switch (true) {
    //                 case stmt instanceof MirGoto: {
    //                     let target = stmt.target();
    //                     let to = this.mirFunc_.blockOf(target.label);
    //                     block.link(to);
    //                     logger.info(`MirGoto link ${block.label} to ${to.label}`);
    //                     break;
    //                 }
    //                 case stmt instanceof MirCond: {
    //                     let trueLabel = stmt.trueLabel();
    //                     let falseLabel = stmt.falseLabel();
    //                     let trueBlock = this.mirFunc_.blockOf(trueLabel.label);
    //                     let falseBlock = this.mirFunc_.blockOf(falseLabel.label);
    //                     block.link(trueBlock);
    //                     block.link(falseBlock);
    //                     logger.info(`MirCond link ${block.label} to ${trueBlock.label} and ${falseBlock.label}`);
    //                     break;
    //                 }
    //                 case stmt instanceof MirRet: {
    //                     block.link(exitBlock);
    //                     logger.info(`MirRet link ${block.label} to exit`);
    //                     break;
    //                 }
    //                 case stmt instanceof MirThrow: {
    //                     // todo: check
    //                     block.link(exitBlock);
    //                     logger.info(`MirThrow link ${block.label} to exit`);
    //                     break;
    //                 }
    //                 default: {
    //                     block.link(nextBlock);
    //                     logger.info(`default link ${block.label} to ${nextBlock.label}`);
    //                 }
    //             }
    //         } else {
    //             block.link(nextBlock);
    //             logger.info(`nostmt link ${block.label} to ${nextBlock.label}`);
    //         }
    //     }
    // }

}