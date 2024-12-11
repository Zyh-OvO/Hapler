import { AbcBlock } from "../../model/abc/AbcBlock";
import { AbcFunc } from "../../model/abc/AbcFunc";
import { AbcProj } from "../../model/abc/AbcProj";
import { MirFunc } from "../../model/mir/MirFunc";
import { MirArg, MirCond, MirContext, MirDefFunc, MirGoto, MirLabel, MirRet, MirStmt, MirValue } from "../../model/mir/Mir";
import { ClassDefine, ClassDefineArg } from "../../pass/mir/funcs/ClassDefine";
import { ReachDefArg, ReachDef } from "../../pass/mir/funcs/ReachDef";
import { MirFuncPassMgr } from "../../pass/mir/FuncPass";
import { Abc2Mir, BuildBlock } from "./Abc2Mir";
import { LexStack } from "./LexStack";
import { ModuleBuilder } from "./ModuleBuilder";
import { PhiElimination } from "../../pass/mir/funcs/PhiElimination";
import { Mir2Text } from "../../pass/mir/funcs/Mir2Text";
import { BlockNaming } from "../../pass/mir/funcs/BlockNaming";
import { LocalNaming } from "../../pass/mir/funcs/LocalNaming";
import { MirContextName } from "../../model/mir/MirOp";
import { AbcModule } from "../../model/abc/AbcModule";
import { CheckRegExist } from "../../pass/mir/funcs/CheckRegExist";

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
    private mirContexts_: Map<MirContextName, MirContext> = new Map();

    constructor(moduleBuilder: ModuleBuilder, func: AbcFunc, defIndex: number) {
        this.moduleBuilder_ = moduleBuilder;
        this.abcFunc_ = func;
        this.defIndex = defIndex;
        this.mirFunc_ = new MirFunc(func.name);
        this.mirFunc_.args = [this.getOrInitCtx(MirContextName.FunctionObject), this.getOrInitCtx(MirContextName.NewTarget), this.getOrInitCtx(MirContextName.This)];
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

    defineFunc(mirDefFunc: MirDefFunc) {
        this.funcDefines_.push(mirDefFunc);
    }

    lexStack(): LexStack {
        return this.moduleBuilder_.lexStack();
    }

    getOrInitCtx(ctxName: MirContextName): MirContext {
        if (!this.mirContexts_.has(ctxName)) {
            this.mirContexts_.set(ctxName, new MirContext(ctxName));
        }
        return this.mirContexts_.get(ctxName)!;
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
        for (let i = 0; i < this.abcFunc_.paraNum; i++) {
            let arg = new MirArg(i);
            this.mirFunc_.args.push(arg);
        }
        let blockReg = this.buildBlocks();
        for (let cls of this.classDefines_.classDefines) {
            this.mirFunc_.classes.push(cls.mirClass);
        }
        let mgr = new MirFuncPassMgr([
            // // run reg pass
            // // reach def, mirreg -> phi -> copy
            Mir2Text,
            ReachDef,
            Mir2Text,
            PhiElimination,
            CheckRegExist,
            ClassDefine,
            BlockNaming,
            LocalNaming,
            // // general pass
            // ClassDefine,
        ]);
        mgr.args.set(ReachDefArg, blockReg);
        mgr.args.set(ClassDefineArg, this.classDefines_);
        mgr.run(this.mirFunc_);

        return this.mirFunc_;
    }

    buildBlocks(): ReachDefArg {
        let blockReg = new ReachDefArg();
        for (let [blockIndex, abcBlock] of this.abcFunc_.blocks.entries()) {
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
        }
        // link blocks
        this.buildCfg();
        return blockReg;
    }

    defFunc(id: string, index: number): MirFunc {
        let sub = this.abcProj().findFunc(id)!;
        let builder = new FuncBuilder(this.moduleBuilder_, sub, index);
        builder.build();
        return builder.mirFunc_;
    }

    private buildCfg() {
        let exitBlock = this.mirFunc_.blockOf("exit")
        for (let i = 0; i < this.mirFunc_.blocks.length - 1; i++) {
            let block = this.mirFunc_.blocks[i];
            let nextBlock = this.mirFunc_.blocks[i + 1];
            let stmt = block.last();
            if (stmt) {
                switch (true) {
                    case stmt instanceof MirGoto: {
                        let target = stmt.target();
                        let to = this.mirFunc_.blockOf(target.label);
                        block.link(to);
                        break;
                    }
                    case stmt instanceof MirCond: {
                        let trueLabel = stmt.trueLabel();
                        let falseLabel = stmt.falseLabel();
                        let trueBlock = this.mirFunc_.blockOf(trueLabel.label);
                        let falseBlock = this.mirFunc_.blockOf(falseLabel.label);
                        block.link(trueBlock);
                        block.link(falseBlock);
                        break;
                    }
                    case stmt instanceof MirRet: {
                        block.link(exitBlock);
                        break;
                    }
                    default: {
                        block.link(nextBlock);
                    }
                }
            } else {
                block.link(nextBlock);
            }
        }
    }

}