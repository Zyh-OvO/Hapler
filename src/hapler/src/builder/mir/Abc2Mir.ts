import { AbcOp } from "../../model/abc/AbcOp";
import { MirBinOp, MirInstinctOp } from "../../model/mir/MirOp";
import { MirBlock } from "../../model/mir/MirBlock";
import { MirAccessor, MirBin, MirCallThis, MirDefClass, MirCond, MirCopy, MirDefFunc, MirGet, MirGoto, MirInstinct, MirLabel, MirLexVar, MirMeta, MirNum, MirReg, MirRet, MirSet, MirStmt, MirStr, MirVar } from "../../model/mir/Mir";
import { DebugAsserts } from "../../utils/DebugAsserts";
import { LexStack } from "./LexStack";
import { Asserts } from "../../utils/Asserts";
import { AbcBlock } from "../../model/abc/AbcBlock";
import { MirClass } from "../../model/mir/MirClass";
import { FuncBuilder } from "./FuncBuilder";
import { ClassBuilder } from "./ClassBuilder";

// ark vm regs:
// acc regs para
export class BlockRegs {
    // local regs
    block: MirBlock;
    uses: MirStmt[];
    defs: MirStmt[];
    regNum: number;
    paraNum: number;
    constructor(reg: number, para: number, block: MirBlock) {
        this.uses = new Array(1 + reg + para);
        this.defs = new Array(1 + reg + para);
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
            // if (!this.uses[index]) {
            //     let reg = new MirReg(index);
            //     this.block.push(reg);
            //     this.uses[index] = reg;
            // }
            // return this.uses[index];
            // // this.defs[index] = reg;
            let reg = new MirReg(index);
            this.block.push(reg);
            this.uses[index] = reg;
            this.defs[index] = reg;
        }
        return this.defs[index]
    }

    public getLength(): number {
        return 1 + this.regNum + this.paraNum;
    }
}

export class BuildBlock {
    public regs: BlockRegs;
    public block: MirBlock;
    constructor(regs: BlockRegs, block: MirBlock) {
        this.regs = regs;
        this.block = block;
    }
}

export class Abc2Mir {
    funcBulder: FuncBuilder;
    defIndex: number;
    constructor(funcBulder: FuncBuilder, defIndex: number) {
        this.funcBulder = funcBulder;
        this.defIndex = defIndex;
    }

    lexStack(): LexStack {
        return this.funcBulder.lexStack();
    }

    setArg(abcBlock: AbcBlock, value: MirStmt[]):BuildBlock {
        let arkBlock = new MirBlock(abcBlock.label);
        let regs = new BlockRegs(this.funcBulder.regNum(), this.funcBulder.paraNum(), arkBlock);
        for (let i = 0; i < value.length; i++) {
            regs.setArg(i, value[i]);
        }
        return new BuildBlock(regs, arkBlock);
    }

    abc2Mir(blockIndex: number, abcBlock: AbcBlock): BuildBlock {
        let currentIndex = this.defIndex + abcBlock.index;
        let arkBlock = new MirBlock(abcBlock.label);
        let regs = new BlockRegs(this.funcBulder.regNum(), this.funcBulder.paraNum(), arkBlock);
        for (let [instIndex, inst] of abcBlock.insts.entries()) {
            switch (inst.op) {
                case AbcOp.NEWLEXENV:
                case AbcOp.NEWLEXENVWITHNAME: {
                    // num of slots in lexenv
                    let num = inst.imms[0];
                    this.lexStack().addEnv(this.funcBulder.id(), num);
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
                case AbcOp.LDHOLE: {
                    regs.acc = MirMeta.HOLE;
                    break;
                }
                case AbcOp.LDTRUE: {
                    regs.acc = MirMeta.TRUE;
                    break;
                }
                case AbcOp.LDFALSE: {
                    regs.acc = MirMeta.FALSE;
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
                    let getObj = arkBlock.push(new MirGet(obj, key));
                    regs.acc = getObj;
                    break;
                }
                case AbcOp.LDLEXVAR: {
                    let level = inst.imms[0];
                    let slot = inst.imms[1];
                    let env = this.lexStack().getTop(level)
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
                    let env = this.lexStack().getTop(level)
                    let val = env.getSlot(slot);
                    arkBlock.push(new MirCopy(val, acc));
                    break;
                }
                case AbcOp.LDEXTERNALMODULEVAR: 
                case AbcOp.STMODULEVAR: {
                    let slot = inst.imms[0];
                    regs.acc = new MirVar(`modulevar_${slot}`);
                    Asserts.pass("module");
                    break;
                }
                case AbcOp.STOWNBYNAME: {
                    let obj = regs.getReg(inst.regs[0]);
                    let key = inst.getStr(0);
                    arkBlock.push(new MirSet(obj, new MirStr(key), regs.acc));
                    break;
                }
                case AbcOp.STOWNBYVALUE: {
                    let obj = regs.getReg(inst.regs[0]);
                    let key = regs.getReg(inst.regs[1]);
                    arkBlock.push(new MirSet(obj, key, regs.acc));
                    break;
                }
                case AbcOp.STOBJBYNAME: {
                    let obj = regs.getReg(inst.regs[0]);
                    let key = new MirStr(inst.getStr(0));
                    arkBlock.push(new MirSet(obj, key, regs.acc,));
                    break;
                }
                case AbcOp.ADD2: {
                    let val = regs.getReg(inst.regs[0]);
                    let add = arkBlock.push(new MirBin(MirBinOp.Add, val, regs.acc));
                    regs.acc = add;
                    break;
                }
                case AbcOp.SUB2: {
                    let val = regs.getReg(inst.regs[0]);
                    let sub = arkBlock.push(new MirBin(MirBinOp.Sub, val, regs.acc));
                    regs.acc = sub;
                    break;
                }
                case AbcOp.LESS: {
                    let acc = regs.acc;
                    let val = regs.getReg(inst.regs[0]);
                    let less = new MirBin(MirBinOp.Less, val, acc);
                    arkBlock.push(less);
                    regs.acc = less;
                    break;
                }
                case AbcOp.GREATER: {
                    let acc = regs.acc;
                    let val = regs.getReg(inst.regs[0]);
                    let gt = new MirBin(MirBinOp.Greater, val, acc);
                    arkBlock.push(gt);
                    regs.acc = gt;
                    break;
                }
                case AbcOp.ISFALSE: {
                    let acc = regs.acc;
                    let ret = new MirInstinct(MirInstinctOp.IsFalse, [acc]);
                    regs.acc = ret;
                    break;
                }
                case AbcOp.INC: {
                    let acc = regs.acc;
                    let mir = arkBlock.push(new MirBin(MirBinOp.Add, acc, new MirNum(1)));
                    regs.acc = mir;
                    break;
                }
                case AbcOp.TONUMERIC: {
                    Asserts.pass("tonumeric");
                    break;
                }
                // jump
                case AbcOp.JMP: {
                    let target = inst.ids[0];
                    let to = this.funcBulder.abcFunc().blockOf(target);
                    let toLabel = this.funcBulder.labels().getOrInit(to);
                    arkBlock.push(new MirGoto(toLabel));
                    DebugAsserts.assert(instIndex == abcBlock.insts.length - 1, "jump/branch must be last inst");
                    break;
                }
                case AbcOp.JNEZ: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBulder.abcFunc().blockOf(target);
                    DebugAsserts.assert(blockIndex + 1 < this.funcBulder.abcFunc().blocks.length, "jnez must have false block");
                    let falseBlock = this.funcBulder.abcFunc().blocks[blockIndex + 1];
                    let acc = regs.acc;
                    let cond = arkBlock.push(new MirBin(MirBinOp.NotEq, acc, new MirNum(0)));
                    let trueLabel = this.funcBulder.labels().getOrInit(trueBlock);
                    let falseLabel = this.funcBulder.labels().getOrInit(falseBlock);
                    arkBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex == abcBlock.insts.length - 1, "jump/branch must be last inst");
                    break;
                }
                case AbcOp.DEFINEMETHOD: {
                    let methodId = inst.getMethod(0);
                    let method = this.funcBulder.defFunc(methodId, currentIndex);
                    let mirFunc = arkBlock.push(new MirDefFunc(method));
                    // arkBlock.push(new MirSet(mirFunc, new MirStr("HomeObject"), regs.acc));
                    regs.acc = mirFunc;
                    break;
                }
                case AbcOp.DEFINEFUNC: {
                    let methodId = inst.ids[0];
                    let func = this.funcBulder.defFunc(methodId, currentIndex);
                    let mirFunc = arkBlock.push(new MirDefFunc(func));
                    regs.acc = mirFunc;
                    this.funcBulder.defineFunc(mirFunc as MirDefFunc);
                    break;
                }
                case AbcOp.DEFINEGETTERSETTERBYVALUE: {
                    let obj = regs.getReg(inst.regs[0]);
                    let key = regs.getReg(inst.regs[1]);
                    let getter = regs.getReg(inst.regs[2]);
                    let setter = regs.getReg(inst.regs[3]);
                    let mirAccessor = arkBlock.push(new MirAccessor(obj, key, getter, setter));
                    regs.acc = mirAccessor;
                    break;
                }
                // class
                case AbcOp.DEFINECLASSWITHBUFFER: {
                    let clsBuilder = new ClassBuilder(this.funcBulder, inst.imms[1], currentIndex);
                    let arkClass: MirClass = clsBuilder.parseLits(inst.getMethod(0), inst.getLitArray(1));
                    let parentClass: MirDefClass = regs.getReg(inst.regs[0]) as MirDefClass;
                    let mirClass: MirDefClass = new MirDefClass(arkClass, parentClass.mirClass);
                    regs.acc = mirClass;
                    this.funcBulder.classDefines().add(mirClass);
                    arkBlock.push(mirClass);
                    break;
                }
                // call inst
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
                // throw if
                case AbcOp.THROW_IFSUPERNOTCORRECTCALL:
                case AbcOp.THROW_UNDEFINEDIFHOLEWITHNAME: {
                    // pass
                    Asserts.pass("throw if");
                    break;
                }
                case AbcOp.RETURNUNDEFINED: {
                    arkBlock.push(new MirRet(MirMeta.UNDEFINED));
                    break;
                }
                case AbcOp.RETURN: {
                    arkBlock.push(new MirRet(regs.acc));
                    break;
                }
                default: {
                    Asserts.todo(`unimplement ${inst}`);
                }
            }
        }
        return new BuildBlock(regs, arkBlock);
    }
}