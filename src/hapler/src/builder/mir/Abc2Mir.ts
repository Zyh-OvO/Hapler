import { AbcOp } from "../../model/abc/AbcOp";
import { MirBinOp, MirContextName, MirInstinctOp, MirUniOp } from "../../model/mir/MirOp";
import { MirBlock } from "../../model/mir/MirBlock";
import { MirAccessor, MirBin, MirCallThis, MirDefClass, MirCond, MirCopy, MirDefFunc, MirGet, MirGoto, MirInstinct, MirMeta, MirNum, MirReg, MirRet, MirSet, MirStmt, MirStr, MirObject, MirArray, MirUni, MirCall, MirGetSuper, MirNew, MirRegex, MirSetSuper, MirApply, MirBigInt, MirThrow, MirError } from "../../model/mir/Mir";
import { DebugAsserts } from "../../utils/DebugAsserts";
import { LexStack } from "./LexStack";
import { Asserts } from "../../utils/Asserts";
import { AbcBlock } from "../../model/abc/AbcBlock";
import { MirClass } from "../../model/mir/MirClass";
import { FuncBuilder } from "./FuncBuilder";
import { ClassBuilder } from "./ClassBuilder";
import { AbcLitType } from "../../model/abc/AbcInst";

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

    setArg(abcBlock: AbcBlock, value: MirStmt[]): BuildBlock {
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
                // lexenv begin
                case AbcOp.NEWLEXENV:
                case AbcOp.NEWLEXENVWITHNAME: {
                    // num of slots in lexenv
                    let num = inst.imms[0];
                    this.lexStack().addEnv(this.funcBulder.id(), num);
                    currentIndex += 1;
                    regs.acc = MirMeta.LEXENV;
                    break;
                }
                case AbcOp.POPLEXENV: {
                    currentIndex -= 1;
                    break;
                }
                // lexenv end
                // new begin
                case AbcOp.NEWOBJRANGE: {
                    let paraNum = inst.imms[1];
                    let classObj = regs.getReg(inst.regs[0]);
                    let args = [];
                    for (let i = 1; i < paraNum; i++) {
                        args.push(new MirBin(MirBinOp.Add, classObj, new MirNum(i)));
                    }
                    regs.acc = arkBlock.push(new MirNew(classObj, args));
                    break;
                }
                case AbcOp.NEWOBJAPPLY: {
                    let classObj = regs.getReg(inst.regs[0]);
                    let args = [regs.acc];
                    regs.acc = arkBlock.push(new MirNew(classObj, args));
                    break;
                }
                // new end
                // create begin
                case AbcOp.CREATEEMPTYOBJECT: {
                    regs.acc = arkBlock.push(new MirObject([]));
                    break;
                }
                case AbcOp.CREATEEMPTYARRAY: {
                    regs.acc = arkBlock.push(new MirArray([]));
                    break;
                }
                case AbcOp.CREATEARRAYWITHBUFFER: {
                    let buffer = inst.getLitArray(0);
                    let items: MirStmt[] = [];
                    for (let item of buffer) {
                        switch (item.litType) {
                            case AbcLitType.I32: {
                                items.push(new MirNum(item.value as number));
                                break;
                            }
                            case AbcLitType.STRING: {
                                items.push(new MirStr(item.value as string));
                                break;
                            }
                            default: {
                                Asserts.unreachable("create array with buffer");
                            }
                        }
                    }
                    regs.acc = arkBlock.push(new MirArray(items));
                    break;
                }
                case AbcOp.CREATEOBJECTWITHBUFFER: {
                    let buffer = inst.getLitArray(0);
                    let properties: MirStmt[] = [];
                    for (let lit of buffer) {
                        switch (lit.litType) {
                            case AbcLitType.I32: {
                                properties.push(new MirNum(lit.value as number));
                                break;
                            }
                            case AbcLitType.STRING: {
                                properties.push(new MirStr(lit.value as string));
                                break;
                            }
                            default: {
                                Asserts.unreachable("create object with buffer");
                            }
                        }
                    }
                    regs.acc = arkBlock.push(new MirObject(properties));
                    break;
                }
                case AbcOp.CREATEREGEXPWITHLITERAL: {
                    let regexStr = inst.getStr(0);
                    let modifier = inst.imms[1];
                    regs.acc = arkBlock.push(new MirRegex(regexStr, modifier));
                    break;
                }
                case AbcOp.CREATEOBJECTWITHEXCLUDEDKEYS: {
                    let range = inst.imms[0];
                    let obj = regs.getReg(inst.regs[0]) as MirObject;
                    DebugAsserts.assert(obj instanceof MirObject, "create object with excluded keys");
                    let begin = regs.getReg(inst.regs[1]);
                    let excludes = [];
                    for (let i = 0; i <= range; i++) {
                        excludes.push(new MirBin(MirBinOp.Add, begin, new MirNum(i)));
                    }
                    regs.acc = arkBlock.push(new MirInstinct(MirInstinctOp.CreateObjectWithExcludedKeys, [obj, ...excludes]));
                    break;
                }
                case AbcOp.CREATEITERRESULTOBJ: {
                    let val = regs.getReg(inst.regs[0]);
                    let done = regs.getReg(inst.regs[1]);
                    regs.acc = arkBlock.push(new MirInstinct(MirInstinctOp.CreateIterResultObject, [val, done]));
                    break;
                }
                case AbcOp.CREATEGENERATOROBJ: {
                    let funcObj = regs.getReg(inst.regs[0]);
                    regs.acc = arkBlock.push(new MirInstinct(MirInstinctOp.CreateGeneratorObj, [funcObj]));
                    break;
                }
                case AbcOp.CREATEASYNCGENERATOROBJ: {
                    let funcObj = regs.getReg(inst.regs[0]);
                    regs.acc = arkBlock.push(new MirInstinct(MirInstinctOp.CreateAsyncGeneratorObj, [funcObj]));
                }
                // create end
                // object operation begin
                case AbcOp.DELOBJPROP: {
                    let obj: MirObject = regs.getReg(inst.regs[0]) as MirObject;
                    DebugAsserts.assert(obj instanceof MirObject, "delobjprop: obj is not a mirobject");
                    arkBlock.push(new MirInstinct(MirInstinctOp.DelObjProp, [obj, regs.acc]));
                    break;
                }
                case AbcOp.COPYDATAPROPERTIES: {
                    //todo: check
                    let from = regs.acc;
                    let to = regs.getReg(inst.regs[0]);
                    regs.acc = arkBlock.push(new MirInstinct(MirInstinctOp.CopyDataProperties, [to, from]));
                    break;
                }
                case AbcOp.DEFINEPROPERTYBYNAME:
                case AbcOp.DEFINEFIELDBYNAME: {
                    let obj = regs.getReg(inst.regs[0]);
                    let key = new MirStr(inst.getStr(0));
                    let val = regs.acc;
                    arkBlock.push(new MirSet(obj, key, val));
                    break;
                }
                // object operation end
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
                case AbcOp.LDAI:
                case AbcOp.FLDAI: {
                    let val = inst.imms[0];
                    regs.acc = new MirNum(val);
                    break;
                }
                case AbcOp.LDUNDEFINED: {
                    regs.acc = MirMeta.UNDEFINED;
                    break;
                }
                case AbcOp.LDNULL: {
                    regs.acc = MirMeta.NULL;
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
                case AbcOp.LDNAN: {
                    regs.acc = MirMeta.NAN;
                    break;
                }
                case AbcOp.LDINFINITY: {
                    regs.acc = MirMeta.INFINITY;
                    break;
                }
                case AbcOp.LDGLOBAL: {
                    regs.acc = MirMeta.GLOBAL;
                    break;
                }
                case AbcOp.LDSYMBOL: {
                    regs.acc = MirMeta.SYMBOL;
                    break;
                }
                case AbcOp.LDNEWTARGET: {
                    Asserts.pass("new target");
                    break;
                }
                case AbcOp.LDTHIS: {
                    regs.acc = this.funcBulder.getOrInitCtx(MirContextName.This);
                    break;
                }
                case AbcOp.LDFUNCTION: {
                    regs.acc = this.funcBulder.getOrInitCtx(MirContextName.FunctionObject);
                    break;
                }
                case AbcOp.GETUNMAPPEDARGS: {
                    regs.acc = this.funcBulder.getOrInitCtx(MirContextName.Arguments);
                    break;
                }
                case AbcOp.COPYRESTARGS: {
                    let start = inst.imms[0];
                    Asserts.todo("copy rest args");
                    break;
                }
                // ld begin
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
                case AbcOp.LDOBJBYVALUE: {
                    let obj = regs.acc;
                    let key = regs.getReg(inst.regs[0]);
                    let getObj = arkBlock.push(new MirGet(obj, key));
                    regs.acc = getObj;
                    break;
                }
                case AbcOp.LDOBJBYINDEX: {
                    let obj = regs.acc;
                    let key = new MirNum(inst.imms[1]);
                    let getObj = arkBlock.push(new MirGet(obj, key));
                    regs.acc = getObj;
                    break;
                }
                case AbcOp.LDTHISBYNAME: {
                    let key = inst.getStr(0);
                    let this_ = this.funcBulder.getOrInitCtx(MirContextName.This);
                    let getObj = arkBlock.push(new MirGet(this_, new MirStr(key)));
                    regs.acc = getObj;
                    break;
                }
                case AbcOp.LDTHISBYVALUE: {
                    let this_ = this.funcBulder.getOrInitCtx(MirContextName.This);
                    regs.acc = arkBlock.push(new MirGet(this_, regs.acc));
                    break;
                }
                case AbcOp.LDSUPERBYVALUE: {
                    let super_ = this.funcBulder.getOrInitCtx(MirContextName.Super);
                    let accessorThis = regs.getReg(inst.regs[0]);
                    regs.acc = arkBlock.push(new MirGetSuper(super_, regs.acc, accessorThis));
                    break;
                }
                case AbcOp.LDSUPERBYNAME: {
                    let super_ = this.funcBulder.getOrInitCtx(MirContextName.Super);
                    let key = new MirStr(inst.getStr(0));
                    regs.acc = arkBlock.push(new MirGetSuper(super_, key, regs.acc));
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
                case AbcOp.LDGLOBALVAR: {
                    let key = inst.getStr(0);
                    let global_ = MirMeta.GLOBAL;
                    let getObj = arkBlock.push(new MirGet(global_, new MirStr(key)));
                    regs.acc = getObj;
                    // todo: may throw error
                    break;
                }
                case AbcOp.TRYLDGLOBALBYNAME: {
                    let key = inst.getStr(0);
                    let global_ = MirMeta.GLOBAL;
                    let getObj = arkBlock.push(new MirGet(global_, new MirStr(key)));
                    regs.acc = getObj;
                    // todo: may throw error
                    break;
                }
                case AbcOp.LDEXTERNALMODULEVAR: {
                    let index = inst.imms[0];
                    regs.acc = this.funcBulder.moduleBuilder().getOrInitImportVar(index);
                    break;
                }
                case AbcOp.LDLOCALMODULEVAR: {
                    let index = inst.imms[0];
                    regs.acc = this.funcBulder.moduleBuilder().getOrInitExportVar(index);
                    break;
                }
                case AbcOp.LDBIGINT: {
                    let val = inst.getStr(0);
                    regs.acc = new MirBigInt(BigInt(val));
                    break;
                }
                case AbcOp.LDPRIVATEPROPERTY: {
                    let level = inst.imms[1];
                    let slot = inst.imms[2];
                    let env = this.lexStack().getTop(level)
                    let val = env.getSlot(slot);
                    regs.acc = arkBlock.push(new MirGet(regs.acc, val));
                    break;
                }
                // ld end
                // st begin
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
                case AbcOp.STGLOBALVAR: {
                    let key = new MirStr(inst.getStr(0));
                    arkBlock.push(new MirSet(MirMeta.GLOBAL, key, regs.acc));
                    break;
                }
                case AbcOp.STMODULEVAR: {
                    let index = inst.imms[0];
                    arkBlock.push(new MirCopy(this.funcBulder.moduleBuilder().getOrInitExportVar(index), regs.acc));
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
                case AbcOp.STOWNBYINDEX: {
                    let obj = regs.getReg(inst.regs[0]);
                    let key = new MirNum(inst.imms[1]);
                    arkBlock.push(new MirSet(obj, key, regs.acc));
                    break;
                }
                case AbcOp.STOWNBYNAMEWITHNAMESET: {
                    let obj = regs.getReg(inst.regs[0]);
                    let key = inst.getStr(0);
                    arkBlock.push(new MirSet(obj, new MirStr(key), regs.acc));
                    DebugAsserts.assert(regs.acc instanceof MirDefFunc, "acc is not a mirdeffunc");
                    let defFunc = regs.acc as MirDefFunc;
                    defFunc.arkFunc.name = key;
                    break;
                }
                case AbcOp.STOWNBYVALUEWITHNAMESET: {
                    let obj = regs.getReg(inst.regs[0]);
                    let key = regs.getReg(inst.regs[1]);
                    arkBlock.push(new MirSet(obj, key, regs.acc));
                    DebugAsserts.assert(regs.acc instanceof MirDefFunc, "acc is not a mirdeffunc");
                    DebugAsserts.assert(key instanceof MirStr, "key is not a mirstr");
                    let defFunc = regs.acc as MirDefFunc;
                    defFunc.arkFunc.name = (key as MirStr).value;
                    break;
                }
                case AbcOp.STOBJBYNAME: {
                    let obj = regs.getReg(inst.regs[0]);
                    let key = new MirStr(inst.getStr(0));
                    arkBlock.push(new MirSet(obj, key, regs.acc));
                    break;
                }
                case AbcOp.STOBJBYVALUE: {
                    let obj = regs.getReg(inst.regs[0]);
                    let key = regs.getReg(inst.regs[1]);
                    arkBlock.push(new MirSet(obj, key, regs.acc));
                    break;
                }
                case AbcOp.STOBJBYINDEX: {
                    let obj = regs.getReg(inst.regs[0]);
                    let key = new MirNum(inst.imms[1]);
                    arkBlock.push(new MirSet(obj, key, regs.acc));
                    break;
                }
                case AbcOp.STTHISBYNAME: {
                    let this_ = this.funcBulder.getOrInitCtx(MirContextName.This);
                    let key = new MirStr(inst.getStr(0));
                    arkBlock.push(new MirSet(this_, key, regs.acc));
                    break;
                }
                case AbcOp.STTHISBYVALUE: {
                    let this_ = this.funcBulder.getOrInitCtx(MirContextName.This);
                    let key = regs.getReg(inst.regs[0]);
                    arkBlock.push(new MirSet(this_, key, regs.acc));
                    break;
                }
                case AbcOp.STSUPERBYVALUE: {
                    let super_ = this.funcBulder.getOrInitCtx(MirContextName.Super);
                    let accessorThis = regs.getReg(inst.regs[0]);
                    let key = regs.getReg(inst.regs[1]);
                    arkBlock.push(new MirSetSuper(super_, key, regs.acc, accessorThis));
                    break;
                }
                case AbcOp.STSUPERBYNAME: {
                    let super_ = this.funcBulder.getOrInitCtx(MirContextName.Super);
                    let key = new MirStr(inst.getStr(0));
                    let accessorThis = regs.getReg(inst.regs[0]);
                    arkBlock.push(new MirSetSuper(super_, key, regs.acc, accessorThis));
                    break;
                }
                case AbcOp.STCONSTTOGLOBALRECORD:
                case AbcOp.STTOGLOBALRECORD: {
                    let key = inst.getStr(0);
                    let global_ = MirMeta.GLOBAL;
                    let setObj = new MirSet(global_, new MirStr(key), regs.acc);
                    arkBlock.push(setObj);
                    break;
                }
                case AbcOp.TRYSTGLOBALBYNAME: {
                    let key = inst.getStr(0);
                    let global_ = MirMeta.GLOBAL;
                    let setObj = new MirSet(global_, new MirStr(key), regs.acc);
                    arkBlock.push(setObj);
                    // todo: may throw error
                    break;
                }
                case AbcOp.STARRAYSPREAD: {
                    let array = regs.getReg(inst.regs[0]);
                    let index = regs.getReg(inst.regs[1]);
                    regs.acc = arkBlock.push(new MirInstinct(MirInstinctOp.StArraySpread, [array, index, regs.acc]));
                    break;
                }
                case AbcOp.STPRIVATEPROPERTY: {
                    let level = inst.imms[1];
                    let slot = inst.imms[2];
                    let obj = regs.getReg(inst.regs[0]);
                    let env = this.lexStack().getTop(level)
                    let key = env.getSlot(slot);
                    arkBlock.push(new MirSet(obj, key, regs.acc));
                    break;
                }
                // st end
                case AbcOp.SETOBJECTWITHPROTO: {
                    let val = regs.getReg(inst.regs[0]);
                    arkBlock.push(new MirSet(regs.acc, new MirStr("__proto__"), val));
                    break;
                }
                case AbcOp.SETGENERATORSTATE: {
                    let generator = regs.acc;
                    let state = inst.imms[0];
                    arkBlock.push(new MirInstinct(MirInstinctOp.SetGeneratorState, [generator, new MirNum(state)]));
                    break;
                }
                // bin begin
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
                case AbcOp.MUL2: {
                    let val = regs.getReg(inst.regs[0]);
                    let mul = arkBlock.push(new MirBin(MirBinOp.Mul, val, regs.acc));
                    regs.acc = mul;
                    break;
                }
                case AbcOp.DIV2: {
                    let val = regs.getReg(inst.regs[0]);
                    let div = arkBlock.push(new MirBin(MirBinOp.Div, val, regs.acc));
                    regs.acc = div;
                }
                case AbcOp.MOD2: {
                    let val = regs.getReg(inst.regs[0]);
                    let mod = arkBlock.push(new MirBin(MirBinOp.Mod, val, regs.acc));
                    regs.acc = mod;
                    break;
                }
                case AbcOp.EQ: {
                    let val = regs.getReg(inst.regs[0]);
                    let eq = arkBlock.push(new MirBin(MirBinOp.Eq, val, regs.acc));
                    regs.acc = eq;
                    break;
                }
                case AbcOp.STRICTEQ: {
                    let val = regs.getReg(inst.regs[0]);
                    let seq = arkBlock.push(new MirBin(MirBinOp.StrictEq, val, regs.acc));
                    regs.acc = seq;
                    break;
                }
                case AbcOp.NOTEQ: {
                    let val = regs.getReg(inst.regs[0]);
                    let neq = arkBlock.push(new MirBin(MirBinOp.NotEq, val, regs.acc));
                    regs.acc = neq;
                    break;
                }
                case AbcOp.STRICTNOTEQ: {
                    let val = regs.getReg(inst.regs[0]);
                    let sneq = arkBlock.push(new MirBin(MirBinOp.StrictNotEq, val, regs.acc));
                    regs.acc = sneq;
                    break;
                }
                case AbcOp.LESS: {
                    let val = regs.getReg(inst.regs[0]);
                    let less = arkBlock.push(new MirBin(MirBinOp.Less, val, regs.acc));
                    regs.acc = less;
                    break;
                }
                case AbcOp.LESSEQ: {
                    let val = regs.getReg(inst.regs[0]);
                    let leq = arkBlock.push(new MirBin(MirBinOp.LessEq, val, regs.acc));
                    regs.acc = leq;
                    break;
                }
                case AbcOp.GREATER: {
                    let val = regs.getReg(inst.regs[0]);
                    let gt = arkBlock.push(new MirBin(MirBinOp.Greater, val, regs.acc));
                    regs.acc = gt;
                    break;
                }
                case AbcOp.GREATEREQ: {
                    let val = regs.getReg(inst.regs[0]);
                    let geq = arkBlock.push(new MirBin(MirBinOp.GreaterEq, val, regs.acc));
                    regs.acc = geq;
                    break;
                }
                case AbcOp.SHL2: {
                    let val = regs.getReg(inst.regs[0]);
                    let shl = arkBlock.push(new MirBin(MirBinOp.Shl, val, regs.acc));
                    regs.acc = shl;
                    break;
                }
                case AbcOp.SHR2: {
                    let val = regs.getReg(inst.regs[0]);
                    let shr = arkBlock.push(new MirBin(MirBinOp.Shr, val, regs.acc));
                    regs.acc = shr;
                    break;
                }
                case AbcOp.ASHR2: {
                    let val = regs.getReg(inst.regs[0]);
                    let ashr = arkBlock.push(new MirBin(MirBinOp.Ashr, val, regs.acc));
                    regs.acc = ashr;
                    break;
                }
                case AbcOp.AND2: {
                    let val = regs.getReg(inst.regs[0]);
                    let and = arkBlock.push(new MirBin(MirBinOp.And, val, regs.acc));
                    regs.acc = and;
                    break;
                }
                case AbcOp.OR2: {
                    let val = regs.getReg(inst.regs[0]);
                    let or = arkBlock.push(new MirBin(MirBinOp.Or, val, regs.acc));
                    regs.acc = or;
                    break;
                }
                case AbcOp.XOR2: {
                    let val = regs.getReg(inst.regs[0]);
                    let xor = arkBlock.push(new MirBin(MirBinOp.Xor, val, regs.acc));
                    regs.acc = xor;
                    break;
                }
                case AbcOp.EXP: {
                    let val = regs.getReg(inst.regs[0]);
                    let exp = arkBlock.push(new MirBin(MirBinOp.Exp, val, regs.acc));
                    regs.acc = exp;
                    break;
                }
                case AbcOp.INC: {
                    let acc = regs.acc;
                    let mir = arkBlock.push(new MirBin(MirBinOp.Add, acc, new MirNum(1)));
                    regs.acc = mir;
                    break;
                }
                case AbcOp.DEC: {
                    let acc = regs.acc;
                    let mir = arkBlock.push(new MirBin(MirBinOp.Sub, acc, new MirNum(1)));
                    regs.acc = mir;
                    break;
                }
                case AbcOp.NEG: {
                    let acc = regs.acc;
                    let mir = arkBlock.push(new MirBin(MirBinOp.Sub, new MirNum(0), acc));
                    regs.acc = mir;
                    break;
                }
                case AbcOp.ISIN: {
                    let acc = regs.acc;
                    let val = regs.getReg(inst.regs[0]);
                    regs.acc = arkBlock.push(new MirBin(MirBinOp.IsIn, val, acc));
                    break;
                }
                case AbcOp.TESTIN: {
                    let level = inst.imms[1];
                    let slot = inst.imms[2];
                    let env = this.lexStack().getTop(level)
                    let val = env.getSlot(slot);
                    regs.acc = arkBlock.push(new MirBin(MirBinOp.IsIn, val, regs.acc));
                    break;
                }
                case AbcOp.INSTANCEOF: {
                    let acc = regs.acc;
                    let val = regs.getReg(inst.regs[0]);
                    regs.acc = arkBlock.push(new MirBin(MirBinOp.InstanceOf, val, acc));
                    break;
                }
                // bin end
                // uni begin
                case AbcOp.NOT: {
                    let acc = regs.acc;
                    let mir = arkBlock.push(new MirUni(MirUniOp.Not, acc));
                    regs.acc = mir;
                    break;
                }
                case AbcOp.TYPEOF: {
                    let acc = regs.acc;
                    regs.acc = arkBlock.push(new MirUni(MirUniOp.Not, acc));
                    break;
                }
                // uni end
                // instinct begin
                case AbcOp.ISFALSE: {
                    let acc = regs.acc;
                    regs.acc = arkBlock.push(new MirInstinct(MirInstinctOp.IsFalse, [acc]));
                    break;
                }
                case AbcOp.ISTRUE: {
                    let acc = regs.acc;
                    regs.acc = arkBlock.push(new MirInstinct(MirInstinctOp.isTrue, [acc]));
                    break;
                }
                case AbcOp.GETNEXTPROPNAME: {
                    regs.acc = arkBlock.push(new MirInstinct(MirInstinctOp.ForInNext, [regs.acc]));
                    break;
                }
                case AbcOp.GETPROPITERATOR: {
                    regs.acc = arkBlock.push(new MirInstinct(MirInstinctOp.ForInIter, [regs.acc]));
                    break;
                }
                case AbcOp.GETITERATOR: {
                    regs.acc = arkBlock.push(new MirInstinct(MirInstinctOp.ForOfIter, [regs.acc]));
                    break;
                }
                case AbcOp.CLOSEITERATOR: {
                    let arg = regs.getReg(inst.regs[0]);
                    regs.acc = arkBlock.push(new MirInstinct(MirInstinctOp.ForOfClose, [arg]));
                    break;
                }
                case AbcOp.GETTEMPLATEOBJECT: {
                    regs.acc = arkBlock.push(new MirInstinct(MirInstinctOp.GetTemplateObject, [regs.acc]));
                    break;
                }
                case AbcOp.GETMODULENAMESPACE: {
                    let index = new MirNum(inst.imms[0]);
                    regs.acc = arkBlock.push(new MirInstinct(MirInstinctOp.GetModuleNamespace, [index]));
                    break;
                }
                case AbcOp.DYNAMICIMPORT: {
                    regs.acc = arkBlock.push(new MirInstinct(MirInstinctOp.ImportCalls, [regs.acc]));
                    break;
                }
                case AbcOp.RESUMEGENERATOR: {
                    regs.acc = arkBlock.push(new MirInstinct(MirInstinctOp.GeneratorResume, [regs.acc]));
                    break;
                }
                case AbcOp.GETRESUMEMODE: {
                    regs.acc = arkBlock.push(new MirInstinct(MirInstinctOp.GetResumeMode, [regs.acc]));
                    break;
                }
                case AbcOp.SUSPENDGENERATOR: {
                    regs.acc = arkBlock.push(new MirInstinct(MirInstinctOp.GeneratorSuspend, [regs.acc]));
                    break;
                }
                case AbcOp.GETASYNCITERATOR: {
                    regs.acc = arkBlock.push(new MirInstinct(MirInstinctOp.GetAsyncIter, [regs.acc]));
                    break;
                }
                // insinct end
                // call runtime begin
                case AbcOp.CALLRUNTIME_NOTIFYCONCURRENTRESULT: {
                    arkBlock.push(new MirInstinct(MirInstinctOp.NotifyConcurrentResult, [regs.acc]));
                    break;
                }
                case AbcOp.CALLRUNTIME_DEFINEFIELDBYVALUE: {
                    let obj = regs.getReg(inst.regs[1]);
                    let key = regs.getReg(inst.regs[0]);
                    let val = regs.acc;
                    arkBlock.push(new MirSet(obj, key, val));
                    break;
                }
                case AbcOp.CALLRUNTIME_DEFINEFIELDBYINDEX: {
                    let obj = regs.getReg(inst.regs[0]);
                    let key = new MirNum(inst.imms[1]);
                    let val = regs.acc;
                    arkBlock.push(new MirSet(obj, key, val));
                    break;
                }
                case AbcOp.CALLRUNTIME_TOPROPERTYKEY: {
                    regs.acc = arkBlock.push(new MirInstinct(MirInstinctOp.ToPropertyKey, [regs.acc]));
                    break;
                }
                case AbcOp.CALLRUNTIME_CREATEPRIVATEPROPERTY: {
                    Asserts.todo("create private property");
                    break;
                }
                case AbcOp.CALLRUNTIME_DEFINEPRIVATEPROPERTY: {
                    let level = inst.imms[1];
                    let slot = inst.imms[2];
                    let obj = regs.getReg(inst.regs[0]);
                    let env = this.lexStack().getTop(level)
                    let val = env.getSlot(slot);
                    arkBlock.push(new MirCopy(val, regs.acc));
                    Asserts.todo("define private property");
                    break;
                }
                case AbcOp.CALLRUNTIME_CALLINIT: {
                    let this_ = regs.getReg(inst.regs[0]);
                    regs.acc = arkBlock.push(new MirCallThis(regs.acc, this_, []));
                    break;
                }
                case AbcOp.CALLRUNTIME_DEFINESENDABLECLASS: {
                    Asserts.todo("define sendable class");
                }
                case AbcOp.CALLRUNTIME_LDSENDABLECLASS: {
                    Asserts.todo("ld sendable class");
                }
                case AbcOp.CALLRUNTIME_LDSENDABLEEXTERNALMODULEVAR: {
                    Asserts.todo("ld sendable external module var");
                }
                case AbcOp.CALLRUNTIME_WIDELDSENDABLEEXTERNALMODULEVAR: {
                    Asserts.todo("wide ld sendable external module var");
                }

                // call runtime end
                case AbcOp.TONUMBER:
                case AbcOp.TONUMERIC: {
                    Asserts.pass("tonumeric or tonumber");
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
                case AbcOp.JEQ: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBulder.abcFunc().blockOf(target);
                    DebugAsserts.assert(blockIndex + 1 < this.funcBulder.abcFunc().blocks.length, "jeq must have false block");
                    let falseBlock = this.funcBulder.abcFunc().blocks[blockIndex + 1];
                    let acc = regs.acc;
                    let val = regs.getReg(inst.regs[0]);
                    let cond = arkBlock.push(new MirBin(MirBinOp.Eq, acc, val));
                    let trueLabel = this.funcBulder.labels().getOrInit(trueBlock);
                    let falseLabel = this.funcBulder.labels().getOrInit(falseBlock);
                    arkBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex == abcBlock.insts.length - 1, "jump/branch must be last inst");
                    break;
                }
                case AbcOp.JNE: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBulder.abcFunc().blockOf(target);
                    DebugAsserts.assert(blockIndex + 1 < this.funcBulder.abcFunc().blocks.length, "jne must have false block");
                    let falseBlock = this.funcBulder.abcFunc().blocks[blockIndex + 1];
                    let acc = regs.acc;
                    let val = regs.getReg(inst.regs[0]);
                    let cond = arkBlock.push(new MirBin(MirBinOp.NotEq, acc, val));
                    let trueLabel = this.funcBulder.labels().getOrInit(trueBlock);
                    let falseLabel = this.funcBulder.labels().getOrInit(falseBlock);
                    arkBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex == abcBlock.insts.length - 1, "jump/branch must be last inst");
                    break;
                }
                case AbcOp.JSTRICTEQ: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBulder.abcFunc().blockOf(target);
                    DebugAsserts.assert(blockIndex + 1 < this.funcBulder.abcFunc().blocks.length, "jstricteq must have false block");
                    let falseBlock = this.funcBulder.abcFunc().blocks[blockIndex + 1];
                    let acc = regs.acc;
                    let val = regs.getReg(inst.regs[0]);
                    let cond = arkBlock.push(new MirBin(MirBinOp.StrictEq, acc, val));
                    let trueLabel = this.funcBulder.labels().getOrInit(trueBlock);
                    let falseLabel = this.funcBulder.labels().getOrInit(falseBlock);
                    arkBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex == abcBlock.insts.length - 1, "jump/branch must be last inst");
                    break;
                }
                case AbcOp.JNSTRICTEQ: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBulder.abcFunc().blockOf(target);
                    DebugAsserts.assert(blockIndex + 1 < this.funcBulder.abcFunc().blocks.length, "jstricteq must have false block");
                    let falseBlock = this.funcBulder.abcFunc().blocks[blockIndex + 1];
                    let acc = regs.acc;
                    let val = regs.getReg(inst.regs[0]);
                    let cond = arkBlock.push(new MirBin(MirBinOp.StrictNotEq, acc, val));
                    let trueLabel = this.funcBulder.labels().getOrInit(trueBlock);
                    let falseLabel = this.funcBulder.labels().getOrInit(falseBlock);
                    arkBlock.push(new MirCond(cond, trueLabel, falseLabel));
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
                case AbcOp.JEQZ: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBulder.abcFunc().blockOf(target);
                    DebugAsserts.assert(blockIndex + 1 < this.funcBulder.abcFunc().blocks.length, "jeqz must have false block");
                    let falseBlock = this.funcBulder.abcFunc().blocks[blockIndex + 1];
                    let acc = regs.acc;
                    let cond = arkBlock.push(new MirBin(MirBinOp.Eq, acc, new MirNum(0)));
                    let trueLabel = this.funcBulder.labels().getOrInit(trueBlock);
                    let falseLabel = this.funcBulder.labels().getOrInit(falseBlock);
                    arkBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex == abcBlock.insts.length - 1, "jump/branch must be last inst");
                    break;
                }
                case AbcOp.JSTRICTEQZ: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBulder.abcFunc().blockOf(target);
                    DebugAsserts.assert(blockIndex + 1 < this.funcBulder.abcFunc().blocks.length, "jstricteqz must have false block");
                    let falseBlock = this.funcBulder.abcFunc().blocks[blockIndex + 1];
                    let acc = regs.acc;
                    let cond = arkBlock.push(new MirBin(MirBinOp.StrictEq, acc, new MirNum(0)));
                    let trueLabel = this.funcBulder.labels().getOrInit(trueBlock);
                    let falseLabel = this.funcBulder.labels().getOrInit(falseBlock);
                    arkBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex == abcBlock.insts.length - 1, "jump/branch must be last inst");
                    break;
                }
                case AbcOp.JNSTRICTEQZ: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBulder.abcFunc().blockOf(target);
                    DebugAsserts.assert(blockIndex + 1 < this.funcBulder.abcFunc().blocks.length, "jnstricteqz must have false block");
                    let falseBlock = this.funcBulder.abcFunc().blocks[blockIndex + 1];
                    let acc = regs.acc;
                    let cond = arkBlock.push(new MirBin(MirBinOp.StrictNotEq, acc, new MirNum(0)));
                    let trueLabel = this.funcBulder.labels().getOrInit(trueBlock);
                    let falseLabel = this.funcBulder.labels().getOrInit(falseBlock);
                    arkBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex == abcBlock.insts.length - 1, "jump/branch must be last inst");
                    break;
                }
                case AbcOp.JEQNULL: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBulder.abcFunc().blockOf(target);
                    DebugAsserts.assert(blockIndex + 1 < this.funcBulder.abcFunc().blocks.length, "jeqnull must have false block");
                    let falseBlock = this.funcBulder.abcFunc().blocks[blockIndex + 1];
                    let acc = regs.acc;
                    let cond = arkBlock.push(new MirBin(MirBinOp.Eq, acc, MirMeta.NULL));
                    let trueLabel = this.funcBulder.labels().getOrInit(trueBlock);
                    let falseLabel = this.funcBulder.labels().getOrInit(falseBlock);
                    arkBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex == abcBlock.insts.length - 1, "jump/branch must be last inst");
                    break;
                }
                case AbcOp.JNENULL: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBulder.abcFunc().blockOf(target);
                    DebugAsserts.assert(blockIndex + 1 < this.funcBulder.abcFunc().blocks.length, "jnenull must have false block");
                    let falseBlock = this.funcBulder.abcFunc().blocks[blockIndex + 1];
                    let acc = regs.acc;
                    let cond = arkBlock.push(new MirBin(MirBinOp.NotEq, acc, MirMeta.NULL));
                    let trueLabel = this.funcBulder.labels().getOrInit(trueBlock);
                    let falseLabel = this.funcBulder.labels().getOrInit(falseBlock);
                    arkBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex == abcBlock.insts.length - 1, "jump/branch must be last inst");
                    break;
                }
                case AbcOp.JSTRICTEQNULL: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBulder.abcFunc().blockOf(target);
                    DebugAsserts.assert(blockIndex + 1 < this.funcBulder.abcFunc().blocks.length, "jstricteqnull must have false block");
                    let falseBlock = this.funcBulder.abcFunc().blocks[blockIndex + 1];
                    let acc = regs.acc;
                    let cond = arkBlock.push(new MirBin(MirBinOp.StrictEq, acc, MirMeta.NULL));
                    let trueLabel = this.funcBulder.labels().getOrInit(trueBlock);
                    let falseLabel = this.funcBulder.labels().getOrInit(falseBlock);
                    arkBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex == abcBlock.insts.length - 1, "jump/branch must be last inst");
                    break;
                }
                case AbcOp.JNSTRICTEQNULL: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBulder.abcFunc().blockOf(target);
                    DebugAsserts.assert(blockIndex + 1 < this.funcBulder.abcFunc().blocks.length, "jnstricteqnull must have false block");
                    let falseBlock = this.funcBulder.abcFunc().blocks[blockIndex + 1];
                    let acc = regs.acc;
                    let cond = arkBlock.push(new MirBin(MirBinOp.StrictNotEq, acc, MirMeta.NULL));
                    let trueLabel = this.funcBulder.labels().getOrInit(trueBlock);
                    let falseLabel = this.funcBulder.labels().getOrInit(falseBlock);
                    arkBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex == abcBlock.insts.length - 1, "jump/branch must be last inst");
                    break;
                }
                case AbcOp.JEQUNDEFINED: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBulder.abcFunc().blockOf(target);
                    DebugAsserts.assert(blockIndex + 1 < this.funcBulder.abcFunc().blocks.length, "jequndefined must have false block");
                    let falseBlock = this.funcBulder.abcFunc().blocks[blockIndex + 1];
                    let acc = regs.acc;
                    let cond = arkBlock.push(new MirBin(MirBinOp.Eq, acc, MirMeta.UNDEFINED));
                    let trueLabel = this.funcBulder.labels().getOrInit(trueBlock);
                    let falseLabel = this.funcBulder.labels().getOrInit(falseBlock);
                    arkBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex == abcBlock.insts.length - 1, "jump/branch must be last inst");
                    break;
                }
                case AbcOp.JNEUNDEFINED: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBulder.abcFunc().blockOf(target);
                    DebugAsserts.assert(blockIndex + 1 < this.funcBulder.abcFunc().blocks.length, "jneundefined must have false block");
                    let falseBlock = this.funcBulder.abcFunc().blocks[blockIndex + 1];
                    let acc = regs.acc;
                    let cond = arkBlock.push(new MirBin(MirBinOp.NotEq, acc, MirMeta.UNDEFINED));
                    let trueLabel = this.funcBulder.labels().getOrInit(trueBlock);
                    let falseLabel = this.funcBulder.labels().getOrInit(falseBlock);
                    arkBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex == abcBlock.insts.length - 1, "jump/branch must be last inst");
                    break;
                }
                case AbcOp.JSTRICTEQUNDEFINED: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBulder.abcFunc().blockOf(target);
                    DebugAsserts.assert(blockIndex + 1 < this.funcBulder.abcFunc().blocks.length, "jstrictequndefined must have false block");
                    let falseBlock = this.funcBulder.abcFunc().blocks[blockIndex + 1];
                    let acc = regs.acc;
                    let cond = arkBlock.push(new MirBin(MirBinOp.StrictEq, acc, MirMeta.UNDEFINED));
                    let trueLabel = this.funcBulder.labels().getOrInit(trueBlock);
                    let falseLabel = this.funcBulder.labels().getOrInit(falseBlock);
                    arkBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex == abcBlock.insts.length - 1, "jump/branch must be last inst");
                    break;
                }
                case AbcOp.JNSTRICTEQUNDEFINED: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBulder.abcFunc().blockOf(target);
                    DebugAsserts.assert(blockIndex + 1 < this.funcBulder.abcFunc().blocks.length, "jnstrictequndefined must have false block");
                    let falseBlock = this.funcBulder.abcFunc().blocks[blockIndex + 1];
                    let acc = regs.acc;
                    let cond = arkBlock.push(new MirBin(MirBinOp.StrictNotEq, acc, MirMeta.UNDEFINED));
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
                    let callThis = arkBlock.push(new MirCallThis(target, this_, [arg]));
                    regs.acc = callThis;
                    break;
                }
                case AbcOp.CALLTHIS2: {
                    let target = regs.acc;
                    let this_ = regs.getReg(inst.regs[0]);
                    let args = [regs.getReg(inst.regs[1]), regs.getReg(inst.regs[2])];
                    let callThis = arkBlock.push(new MirCallThis(target, this_, args));
                    regs.acc = callThis;
                    break;
                }
                case AbcOp.CALLTHIS3: {
                    let target = regs.acc;
                    let this_ = regs.getReg(inst.regs[0]);
                    let args = [regs.getReg(inst.regs[1]), regs.getReg(inst.regs[2]), regs.getReg(inst.regs[3])];
                    let callThis = arkBlock.push(new MirCallThis(target, this_, args));
                    regs.acc = callThis;
                    break;
                }
                case AbcOp.APPLY: {
                    let target = regs.acc;
                    let this_ = regs.getReg(inst.regs[0]);
                    let args = regs.getReg(inst.regs[1]);
                    let apply = arkBlock.push(new MirApply(target, this_, args));
                    regs.acc = apply;
                    break;
                }
                case AbcOp.CALLTHISRANGE: {
                    let target = regs.acc;
                    let this_ = regs.getReg(inst.regs[0]);
                    let argNum = inst.imms[1];
                    let args: MirStmt[] = [];
                    for (let i = 1; i <= argNum; i++) {
                        let arg = arkBlock.push(new MirBin(MirBinOp.Add, this_, new MirNum(i)));
                        args.push(arg);
                    }
                    let call = arkBlock.push(new MirCallThis(target, this_, args));
                    regs.acc = call;
                    break;
                }
                case AbcOp.CALLARG0: {
                    let target = regs.acc;
                    let call = arkBlock.push(new MirCall(target, []));
                    regs.acc = call;
                    break;
                }
                case AbcOp.CALLARG1: {
                    let target = regs.acc;
                    let arg = regs.getReg(inst.regs[0]);
                    let call = arkBlock.push(new MirCall(target, [arg]));
                    regs.acc = call;
                    break;
                }
                case AbcOp.CALLARGS2: {
                    let target = regs.acc;
                    let args = [regs.getReg(inst.regs[0]), regs.getReg(inst.regs[1])];
                    let call = arkBlock.push(new MirCall(target, args));
                    regs.acc = call;
                    break;
                }
                case AbcOp.CALLARGS3: {
                    let target = regs.acc;
                    let args = [regs.getReg(inst.regs[0]), regs.getReg(inst.regs[1]), regs.getReg(inst.regs[2])];
                    let call = arkBlock.push(new MirCall(target, args));
                    regs.acc = call;
                    break;
                }
                case AbcOp.CALLRANGE: {
                    let target = regs.acc;
                    let argStart = regs.getReg(inst.regs[0]);
                    let argNum = inst.imms[1];
                    let args: MirStmt[] = [];
                    for (let i = 0; i < argNum; i++) {
                        let arg = arkBlock.push(new MirBin(MirBinOp.Add, argStart, new MirNum(i)));
                        args.push(arg);
                    }
                    let call = arkBlock.push(new MirCall(target, args));
                    regs.acc = call;
                    break;
                }
                case AbcOp.SUPERCALLTHISRANGE: {
                    let argStart = regs.getReg(inst.regs[0]);
                    let argNum = inst.imms[1];
                    let args: MirStmt[] = [];
                    for (let i = 0; i < argNum; i++) {
                        let arg = arkBlock.push(new MirBin(MirBinOp.Add, argStart, new MirNum(i)));
                        args.push(arg);
                    }
                    let call = arkBlock.push(new MirInstinct(MirInstinctOp.SuperCallThis, args));
                    regs.acc = call;
                    break;
                }
                case AbcOp.SUPERCALLSPREAD: {
                    let args = regs.getReg(inst.regs[0]);
                    let class_: MirDefClass = regs.acc as MirDefClass;
                    DebugAsserts.assert(class_ instanceof MirDefClass, "supercallspread: acc is not a class");
                    regs.acc = arkBlock.push(new MirInstinct(MirInstinctOp.SuperCall, [class_, args]));
                    break;
                }
                case AbcOp.SUPERCALLARROWRANGE: {
                    let class_: MirDefClass = regs.acc as MirDefClass;
                    DebugAsserts.assert(class_ instanceof MirDefClass, "supercallspread: acc is not a class");
                    let argStart = regs.getReg(inst.regs[0]);
                    let argNum = inst.imms[1];
                    let args: MirStmt[] = [];
                    for (let i = 0; i < argNum; i++) {
                        let arg = arkBlock.push(new MirBin(MirBinOp.Add, argStart, new MirNum(i)));
                        args.push(arg);
                    }
                    let call = arkBlock.push(new MirInstinct(MirInstinctOp.SuperCall, [class_, ...args]));
                    regs.acc = call;
                    break;
                }
                // async begin
                case AbcOp.ASYNCFUNCTIONRESOLVE: {
                    let asyncFunc = regs.getReg(inst.regs[0]);
                    let value = regs.acc;
                    regs.acc = arkBlock.push(new MirInstinct(MirInstinctOp.AsyncFunctionResolve, [asyncFunc, value]));
                    break;
                }
                case AbcOp.ASYNCFUNCTIONREJECT: {
                    let asyncFunc = regs.getReg(inst.regs[0]);
                    let value = regs.acc;
                    regs.acc = arkBlock.push(new MirInstinct(MirInstinctOp.AsyncFunctionReject, [asyncFunc, value]));
                    break;
                }
                case AbcOp.ASYNCGENERATORREJECT:
                case AbcOp.ASYNCFUNCTIONENTER: {
                    Asserts.todo('async');
                }
                case AbcOp.ASYNCGENERATORRESOLVE: {
                    let generator = regs.getReg(inst.regs[0]);
                    let value = regs.getReg(inst.regs[1]);
                    let done = regs.getReg(inst.regs[2]);
                    regs.acc = arkBlock.push(new MirInstinct(MirInstinctOp.AsyncGeneratorResolve, [generator, value, done]));
                    break;
                }
                case AbcOp.ASYNCFUNCTIONAWAITUNCAUGHT: {
                    let func = regs.getReg(inst.regs[0]);
                    regs.acc = arkBlock.push(new MirInstinct(MirInstinctOp.AwaitExpression, [func, regs.acc]));
                    break;
                }
                // async end
                case AbcOp.DEBUGGER: {
                    Asserts.pass("debugger");
                    break;
                }
                case AbcOp.NOP: {
                    Asserts.pass("nop");
                    break;
                }
                // throw if
                case AbcOp.THROW_IFSUPERNOTCORRECTCALL:
                case AbcOp.THROW_UNDEFINEDIFHOLEWITHNAME:
                case AbcOp.THROW_IFNOTOBJECT: 
                case AbcOp.THROW_UNDEFINEDIFHOLE: {
                    // pass
                    Asserts.pass("throw if");
                    break;
                }
                // throw begin
                case AbcOp.THROW: {
                    let value = regs.acc;
                    arkBlock.push(new MirThrow(value));
                    break;
                }
                case AbcOp.THROW_NOTEXISTS: {
                    arkBlock.push(new MirThrow(MirError.NOT_EXIST));
                    break;
                }
                case AbcOp.THROW_PATTERNNONCOERCIBLE: {
                    arkBlock.push(new MirThrow(MirError.PATTERN_NON_COERCIBLE));
                    break;
                }
                case AbcOp.THROW_DELETESUPERPROPERTY: {
                    arkBlock.push(new MirThrow(MirError.DELETE_SUPER_PROPERTY));
                    break;
                }
                case AbcOp.THROW_CONSTASSIGNMENT: {
                    arkBlock.push(new MirThrow(MirError.CONST_ASSIGNMENT));
                    break;
                }
                // throw end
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