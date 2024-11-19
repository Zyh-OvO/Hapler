import { AbcBlock } from "../../model/abc/AbcBlock";
import { AbcFunc } from "../../model/abc/AbcFunc";
import { AbcProj } from "../../model/abc/AbcProj";
import { MirFunc } from "../../model/mir/MirFunc";
import { MirArg, MirCond, MirGoto, MirLabel, MirRet } from "../../model/mir/Mir";
import { ClassDefine, ClassDefineArg } from "../../pass/mir/funcs/ClassDefine";
import { ReachDefArg, ReachDef } from "../../pass/mir/funcs/ReachDef";
import { MirFuncPassMgr } from "../../pass/mir/FuncPass";
import { Abc2Mir, BuildBlock } from "./Abc2Mir";
import { LexStack } from "./LexStack";
import { ModuleBuilder } from "./ModuleBuilder";
import { PhiElimination } from "../../pass/mir/funcs/PhiElimination";
import { Mir2Text } from "../../pass/mir/funcs/Mir2Text";
import { BlockNaming } from "../../pass/mir/funcs/BlockNaming";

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
    private arkFunc_: MirFunc;
    private defIndex: number;
    private labels_ = new FuncLabels();
    private classDefines_: ClassDefineArg = new ClassDefineArg();
    constructor(moduleBuilder: ModuleBuilder, func: AbcFunc, defIndex: number) {
        this.moduleBuilder_ = moduleBuilder;
        this.abcFunc_ = func;
        this.defIndex = defIndex;
        this.arkFunc_ = new MirFunc(func.name);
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

    labels(): FuncLabels {
        return this.labels_;
    }

    classDefines(): ClassDefineArg {
        return this.classDefines_;
    }

    lexStack(): LexStack {
        return this.moduleBuilder_.lexStack();
    }

    abcProj(): AbcProj {
        return this.moduleBuilder_.abcProj();
    }

    abcFunc(): AbcFunc {
        return this.abcFunc_;
    }

    build(): MirFunc {
        for (let i = 0; i < this.abcFunc_.paraNum; i++) {
            let arg = new MirArg(i);
            this.arkFunc_.args.push(arg);
        }
        let blockReg = this.buildBlocks();

        let mgr = new MirFuncPassMgr([
            // // run reg pass
            // // reach def, mirreg -> phi -> copy
            Mir2Text,
            ReachDef,
            Mir2Text,
            PhiElimination,
            BlockNaming,
            ClassDefine,
            // // general pass
            // ClassDefine,
        ]);
        mgr.args.set(ReachDefArg, blockReg);
        mgr.args.set(ClassDefineArg, this.classDefines_);
        mgr.run(this.arkFunc_);

        return this.arkFunc_;
    }

    buildBlocks(): ReachDefArg {
        let blockReg = new ReachDefArg();
        for (let [blockIndex, abcBlock] of this.abcFunc_.blocks.entries()) {
            let ret;
            let lexIndex = this.defIndex + abcBlock.index;
            if (blockIndex === 0) {
                let transformer = new Abc2Mir(this, lexIndex);
                ret = transformer.setArg(abcBlock, this.arkFunc_.args);
            } else {
                let transformer = new Abc2Mir(this, lexIndex);
                ret = transformer.abc2Mir(blockIndex, abcBlock);
            }
            blockReg.addBlockReg(new BuildBlock(ret.regs, ret.block));
            this.arkFunc_.push(ret.block);
        }
        // link blocks
        this.buildCfg();
        return blockReg;
    }

    defFunc(id: string, index: number): MirFunc {
        let sub = this.abcProj().findFunc(id)!;
        let builder = new FuncBuilder(this.moduleBuilder_, sub, index);
        builder.build();
        return builder.arkFunc_;
    }

    private buildCfg() {
        let exitBlock = this.arkFunc_.blockOf("exit")
        for (let i = 0; i < this.arkFunc_.blocks.length - 1; i++) {
            let block = this.arkFunc_.blocks[i];
            let nextBlock = this.arkFunc_.blocks[i + 1];
            let stmt = block.last();
            if (stmt) {
                switch (true) {
                    case stmt instanceof MirGoto: {
                        let target = stmt.target;
                        let to = this.arkFunc_.blockOf(target.label);
                        block.link(to);
                        break;
                    }
                    case stmt instanceof MirCond: {
                        let trueLabel = stmt.trueLabel;
                        let falseLabel = stmt.falseLabel;
                        let trueBlock = this.arkFunc_.blockOf(trueLabel.label);
                        let falseBlock = this.arkFunc_.blockOf(falseLabel.label);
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