import { AbcFunc } from "../../abc/AbcFunc";
import { AbcProj } from "../../abc/AbcProj";
import { AbcOp } from "../../abc/AbcOp";
import { ArkBin, ArkInstinct } from "../../mir/Ark";
import { ArkBlock } from "../../mir/ArkBlock";
import { ArkFunc } from "../../mir/ArkFunc";
import { MirBin, MirCall, MirCallThis, MirClass, MirCond, MirCopy, MirFunc, MirGet, MirGoto, MirInstinct, MirLabel, MirLexVar, MirMeta, MirNum, MirReg, MirRet, MirStmt, MirStr } from "../../mir/Mir";
import { DebugAsserts } from "../../utils/DebugAsserts";
import { LexStack } from "./LexStack";
import { Asserts } from "../../utils/Asserts";
import { AbcBlock } from "../../abc/AbcBlock";
import { PhiElimination, PhiSet } from "../../pass/funcs/PhiElimination";
import { ArkClass, ArkProp } from "../../mir/ArkClass";
import { AbcLit } from "../../abc/AbcInst";
import { ReachDef } from "../../pass/funcs/ReachDef";

// ark vm regs:
// acc regs para
export class BlockRegs {
    // local regs
    block: ArkBlock;
    uses: MirStmt[];
    defs: MirStmt[];
    regNum: number;
    paraNum: number;
    constructor(reg: number, para: number, block: ArkBlock) {
        this.uses = [];
        this.defs = [];
        this.regNum = reg;
        this.paraNum = para;
        this.block = block;
    }

    get acc(): MirStmt {
        return this.getOrInit(0);
    }

    set acc(value: MirStmt) {
        this.defs[0] = value;
    }

    setArg(index: number, value: MirStmt) {
        this.defs[1 + this.regNum + index] = value;
    }

    setReg(index: number, value: MirStmt) {
        this.defs[1 + index] = value;
    }

    getArg(index: number): MirStmt {
        return this.getOrInit(1 + this.regNum + index)
    }

    getReg(index: number): MirStmt {
        return this.getOrInit(1 + index)
    }

    getOrInit(index: number): MirStmt {
        if (!this.defs[index]) {
            let reg = new MirReg(index);
            this.block.push(reg);
            this.uses[index] = reg;
            this.defs[index] = reg;
        }
        return this.defs[index]
    }
}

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

export class Abc2Mir {
    arkProj: AbcProj;
    lexStack: LexStack;
    lexVarCounter: number;
    constructor(arkProj: AbcProj) {
        this.arkProj = arkProj;
        this.lexStack = new LexStack();
        this.lexVarCounter = 0;
    }

    nextLexVar() {
        let name = `$e${this.lexVarCounter}`;
        this.lexVarCounter++;
        return new MirLexVar(name);
    }

    buildFunc(func: AbcFunc, defIndex: number) {
        let arkFunc = this.abc2Mir(func, defIndex);
        // reach def, mirreg -> phi -> copy
        let passes = [
            PhiElimination
        ]
        for (let Ptype of passes) {
            let pass = new Ptype();
            pass.run(arkFunc, new PhiSet());
        }
        return arkFunc;
    }

    buildClass(ctor: string, lits: AbcLit[], paraNum: number, defIndex: number): ArkClass {
        // todo: class
        let ctFunc = this.buildFunc(this.arkProj.findFunc(ctor)!, defIndex);
        let props: ArkProp[] = [];
        for (let lit of lits) {
            let propFunc = this.buildFunc(this.arkProj.findFunc(lit.name)!, defIndex);
            // 区分
            props.push(new ArkProp(propFunc));
        }
        return new ArkClass(ctFunc, props);
    }

    abc2Mir(func: AbcFunc, defIndex: number): ArkFunc {
        let arkFunc = new ArkFunc(func.name);
        let funcLabels = new FuncLabels();
        ReachDef.clearBlockRegMap();
        for (let [abcBlockIndex, abcBlock] of func.blocks.entries()) {
            let currentIndex = defIndex + abcBlock.index;
            let arkBlock = new ArkBlock(abcBlock.label);
            let regs = new BlockRegs(func.regNum, func.paraNum, arkBlock);
            for (let [instIndex, inst] of abcBlock.insts.entries()) {
                switch (inst.op) {
                    case AbcOp.NEWLEXENV:
                    case AbcOp.NEWLEXENVWITHNAME: {
                        // num of slots in lexenv
                        let num = inst.imms[0];
                        this.lexStack.addEnv(func.id, num);
                        currentIndex += 1;
                        regs.acc = MirMeta.LEXENV;
                        break;
                    }
                    case AbcOp.MOV: {
                        let to = inst.regs[0];
                        let from = inst.regs[1];
                        let freg = regs.getReg(from);
                        regs.setReg(to, freg);
                        break;
                    }
                    case AbcOp.LDA: {
                        let reg = inst.regs[0];
                        let val = regs.getReg(reg);
                        regs.acc = val;
                        break;
                    }
                    case AbcOp.LDAI: {
                        let val = inst.imms[0];
                        regs.acc = new MirNum(val);
                        break;
                    }
                    case AbcOp.LDUNDEFINED: {
                        regs.acc = MirMeta.UNDEFINED;
                        break;
                    }
                    case AbcOp.LDA_STR: {
                        let str = inst.getStr(0);
                        regs.acc = new MirStr(str);
                        break;
                    }
                    case AbcOp.LDOBJBYNAME: {
                        let obj = regs.acc;
                        let key = new MirStr(inst.getStr(0));
                        let getObj = new MirGet(obj, key);
                        arkBlock.push(getObj);
                        regs.acc = getObj;
                        break;
                    }
                    case AbcOp.LDLEXVAR: {
                        let level = inst.imms[0];
                        let slot = inst.imms[1];
                        let env = this.lexStack.getTop(level)
                        let val = env.getSlot(slot);
                        regs.acc = val;
                        break;
                    }
                    case AbcOp.TRYLDGLOBALBYNAME: {
                        let key = inst.getStr(0);
                        let global_ = MirMeta.GLOBAL;
                        let getObj = new MirGet(global_, new MirStr(key));
                        arkBlock.push(getObj);
                        regs.acc = getObj;
                        // todo: may throw error
                        break;
                    }
                    case AbcOp.STA: {
                        let reg = inst.regs[0];
                        let val = regs.acc;
                        regs.setReg(reg, val);
                        break;
                    }
                    case AbcOp.STLEXVAR: {
                        let acc = regs.acc;
                        let level = inst.imms[0];
                        let slot = inst.imms[1];
                        let env = this.lexStack.getTop(level)
                        let val = env.getSlot(slot);
                        arkBlock.push(new MirCopy(val, acc));
                        break;
                    }
                    case AbcOp.STMODULEVAR: {
                        let val = regs.acc;
                        let slot = inst.imms[0];
                        Asserts.pass("module");
                        break;
                    }
                    case AbcOp.DEFINECLASSWITHBUFFER: {
                        let arkClass: ArkClass = this.buildClass(inst.getMethod(0), inst.getLitArray(1), inst.imms[1], currentIndex);
                        let parentClass: MirClass = regs.getReg(inst.regs[0]) as MirClass;
                        let mirClass: MirClass = new MirClass(arkClass, parentClass.arkClass);
                        regs.acc = mirClass;
                        arkBlock.push(mirClass);
                        break;
                    }
                    case AbcOp.ADD2: {
                        let acc = regs.acc;
                        let val = regs.getReg(inst.regs[0]);
                        let add = new MirBin(ArkBin.Add, acc, val);
                        arkBlock.push(add);
                        regs.acc = add;
                        break;
                    }
                    case AbcOp.LESS: {
                        let acc = regs.acc;
                        let val = regs.getReg(inst.regs[0]);
                        let less = new MirBin(ArkBin.Less, val, acc);
                        arkBlock.push(less);
                        regs.acc = acc;
                        break;
                    }
                    case AbcOp.GREATER: {
                        let acc = regs.acc;
                        let val = regs.getReg(inst.regs[0]);
                        let gt = new MirBin(ArkBin.Greater, val, acc);
                        arkBlock.push(gt);
                        regs.acc = acc;
                        break;
                    }
                    case AbcOp.ISFALSE: {
                        let acc = regs.acc;
                        let ret = new MirInstinct(ArkInstinct.IsFalse, [acc]);
                        regs.acc = ret;
                        break;
                    }
                    case AbcOp.INC: {
                        let acc = regs.acc;
                        let mir = arkBlock.push(new MirBin(ArkBin.Add, acc, new MirNum(1)));
                        regs.acc = mir;
                        break;
                    }
                    case AbcOp.TONUMERIC: {
                        Asserts.pass("tonumeric");
                        break;
                    }
                    case AbcOp.JMP: {
                        let target = inst.ids[0];
                        let to = func.blockOf(target);
                        let toLabel = funcLabels.getOrInit(to);
                        arkBlock.push(new MirGoto(toLabel));
                        DebugAsserts.assert(instIndex == abcBlock.insts.length - 1, "jump/branch must be last inst");
                        break;
                    }
                    case AbcOp.JNEZ: {
                        let target = inst.ids[0];
                        let trueBlock = func.blockOf(target);
                        DebugAsserts.assert(abcBlockIndex + 1 < func.blocks.length, "jnez must have false block");
                        let falseBlock = func.blocks[abcBlockIndex + 1];
                        let acc = regs.acc;
                        let cond = new MirBin(ArkBin.NotEq, acc, new MirNum(0));
                        arkBlock.push(cond);
                        let trueLabel = funcLabels.getOrInit(trueBlock);
                        let falseLabel = funcLabels.getOrInit(falseBlock);
                        arkBlock.push(new MirCond(cond, trueLabel, falseLabel));
                        DebugAsserts.assert(instIndex == abcBlock.insts.length - 1, "jump/branch must be last inst");
                        break;
                    }
                    case AbcOp.DEFINEMETHOD: {
                        let id = inst.ids[0];
                        let sub = this.arkProj.findFunc(id)!;
                        let subFunc = this.buildFunc(sub, currentIndex);
                        let mirFunc = new MirFunc(subFunc);
                        regs.acc = mirFunc;
                        break;
                    }
                    case AbcOp.DEFINEFUNC: {
                        let id = inst.ids[0];
                        let sub = this.arkProj.findFunc(id)!;
                        let subFunc = this.buildFunc(sub, currentIndex);
                        let mirFunc = new MirFunc(subFunc);
                        regs.acc = mirFunc;
                        break;
                    }
                    case AbcOp.CALLTHIS0: {
                        let target = regs.acc;
                        let this_ = regs.getReg(inst.regs[0]);
                        let callThis = new MirCallThis(target, this_, []);
                        regs.acc = callThis;
                        arkBlock.push(callThis);
                        break;
                    }
                    case AbcOp.CALLTHIS1: {
                        let target = regs.acc;
                        let this_ = regs.getReg(inst.regs[0]);
                        let arg = regs.getReg(inst.regs[1]);
                        let callThis = new MirCallThis(target, this_, [arg]);
                        regs.acc = callThis;
                        arkBlock.push(callThis);
                        break;
                    }
                    case AbcOp.THROW_UNDEFINEDIFHOLEWITHNAME: {
                        // pass
                        Asserts.pass("throw");
                        break;
                    }
                    case AbcOp.RETURNUNDEFINED: {
                        arkBlock.push(new MirRet(MirMeta.UNDEFINED))
                        break;
                    }
                    default: {
                        Asserts.todo(`unimplement ${inst}`);
                    }
                }
            }
            ReachDef.addBlockReg(abcBlock, regs);
            arkFunc.push(arkBlock);
        }
        // link blocks
        this.buildCfg(arkFunc);
        return arkFunc;
    }

    private buildCfg(func: ArkFunc) {
        let exitBlock = func.blockOf("exit")
        for (let i = 0; i < func.blocks.length - 1; i++) {
            let block = func.blocks[i];
            let nextBlock = func.blocks[i + 1];
            let stmt = block.last();
            if (stmt) {
                switch (true) {
                    case stmt instanceof MirGoto: {
                        let target = stmt.target;
                        let to = func.blockOf(target.label);
                        block.link(to);
                        break;
                    }
                    case stmt instanceof MirCond: {
                        let trueLabel = stmt.trueLabel;
                        let falseLabel = stmt.falseLabel;
                        let trueBlock = func.blockOf(trueLabel.label);
                        let falseBlock = func.blockOf(falseLabel.label);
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

    fromModule(name: string) {
        // let entry = this.arkProj.findFunc(name)!;
        // let arkFunc = this.buildFunc(entry, 0);
        this.fromFunc(name);
        debugger;
    }

    fromFunc(name: string) {
        let entry = this.arkProj.findFunc(name)!;
        let arkFunc = this.buildFunc(entry, 0);
        debugger;
    }
}