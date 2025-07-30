import { AbcOp } from "../../model/abc/AbcOp";
import { MirBinOp, MirContextSymbol, MirInstinctOp, MirUniOp } from "../../model/mir/MirOp";
import { MirBlock } from "../../model/mir/MirBlock";
import { MirAccessor, MirBin, MirCallThis, MirDefClass, MirCond, MirCopy, MirDefFunc, MirGet, MirGoto, MirInstinct, MirMeta, MirNum, MirReg, MirRet, MirSet, MirStmt, MirStr, MirObject, MirArray, MirUni, MirCall, MirGetSuper, MirNew, MirRegex, MirSetSuper, MirBigInt, MirThrow, MirError, MirLabel, MirApply, MirVar } from "../../model/mir/Mir";
import { DebugAsserts } from "../../utils/DebugAsserts";
import { LexStack } from "./LexStack";
import { Asserts } from "../../utils/Asserts";
import { AbcBlock } from "../../model/abc/AbcBlock";
import { MirClass } from "../../model/mir/MirClass";
import { FuncBuilder } from "./FuncBuilder";
import { ClassBuilder } from "./ClassBuilder";
import { AbcLitType } from "../../model/abc/AbcInst";
import Logger, { LOG_MODULE_TYPE } from '../../../utils/logger';
import { MirFunc } from "../../model/mir/MirFunc";

const logger = Logger.getLogger(LOG_MODULE_TYPE.HAPLER, 'Abc2Mir');

// ark vm regs:
// acc regs para
export class BlockRegs {
    // local regs
    block: MirBlock;
    prevs: BlockRegs[] = [];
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

    private getOrInit(index: number): MirStmt {
        if (!this.defs[index]) {
            if (!this.uses[index]) {
                let reg = new MirReg(index);
                this.block.push(reg);
                this.uses[index] = reg;
            }
            return this.uses[index];
        }
        return this.defs[index]
    }

    public getLength(): number {
        return 1 + this.regNum + this.paraNum;
    }
}

export class BuildBlockResult {
    public regs: BlockRegs;
    public block: MirBlock;
    constructor(regs: BlockRegs, block: MirBlock) {
        this.regs = regs;
        this.block = block;
    }
}

export class Abc2Mir {
    private funcBuilder: FuncBuilder;
    private defIndex: number;
    private blockIndex: number;
    private abcBlock: AbcBlock;
    private mirBlock: MirBlock;
    private regs: BlockRegs;
    constructor(funcBuilder: FuncBuilder, defIndex: number, blockIndex: number, abcBlock: AbcBlock) {
        this.funcBuilder = funcBuilder;
        this.defIndex = defIndex;
        this.blockIndex = blockIndex;
        this.abcBlock = abcBlock;
        this.mirBlock = new MirBlock(abcBlock.label);
        this.regs = new BlockRegs(funcBuilder.regNum(), funcBuilder.paraNum(), this.mirBlock);
    }

    lexStack(): LexStack {
        return this.funcBuilder.lexStack();
    }

    setArg(value: MirStmt[]) {
        for (let i = 0; i < value.length; i++) {
            this.regs.setArg(i, value[i]);
        }
    }

    setError(errName: string) {
        this.regs.acc = new MirVar(errName);
    }

    abc2Mir(): BuildBlockResult {
        // currentIndex表示的是当前词法环境的层级，最小为0，且每一层级可能有多个词法环境
        let currentIndex = this.defIndex;
        for (let [instIndex, inst] of this.abcBlock.insts.entries()) {
            switch (inst.op) {
                // ----------------lexenv begin----------------
                case AbcOp.NEWLEXENV:
                case AbcOp.NEWLEXENVWITHNAME:
                case AbcOp.WIDE_NEWLEXENV:
                case AbcOp.WIDE_NEWLEXENVWITHNAME: {
                    // num of slots in lexenv
                    let num = inst.imms[0];
                    this.lexStack().addEnv(this.funcBuilder.mirFunc(), num);
                    currentIndex += 1;
                    this.regs.acc = MirMeta.LEXENV;
                    break;
                }
                case AbcOp.POPLEXENV: {
                    currentIndex -= 1;
                    this.lexStack().popEnv();
                    break;
                }
                // ----------------lexenv end----------------
                // ----------------new begin----------------
                case AbcOp.NEWOBJRANGE: {
                    let paraNum = inst.imms[1];
                    let classObj = this.regs.getReg(inst.regs[0]);
                    let args = [];
                    for (let i = 1; i < paraNum; i++) {
                        args.push(this.regs.getReg(inst.regs[0] + i));
                    }
                    this.regs.acc = this.mirBlock.push(new MirNew(classObj, args));
                    break;
                }
                case AbcOp.WIDE_NEWOBJRANGE: {
                    let paraNum = inst.imms[0];
                    let classObj = this.regs.getReg(inst.regs[0]);
                    let args = [];
                    for (let i = 1; i < paraNum; i++) {
                        args.push(this.regs.getReg(inst.regs[0] + i));
                    }
                    this.regs.acc = this.mirBlock.push(new MirNew(classObj, args));
                    break;
                }
                case AbcOp.NEWOBJAPPLY: {
                    let classObj = this.regs.getReg(inst.regs[0]);
                    let args = [this.regs.acc];
                    this.regs.acc = this.mirBlock.push(new MirNew(classObj, args));
                    break;
                }
                // ----------------new end----------------
                // ----------------create begin----------------
                case AbcOp.CREATEEMPTYOBJECT: {
                    this.regs.acc = this.mirBlock.push(new MirObject([]));
                    break;
                }
                case AbcOp.CREATEEMPTYARRAY: {
                    this.regs.acc = this.mirBlock.push(new MirArray([]));
                    break;
                }
                case AbcOp.CREATEARRAYWITHBUFFER: {
                    let buffer = inst.getLitArray(0);
                    let items: MirStmt[] = [];
                    for (let item of buffer) {
                        switch (item.litType) {
                            case AbcLitType.NULL_VALUE:
                            case AbcLitType.INT:
                            case AbcLitType.UINT:
                            case AbcLitType.FLOAT: {
                                items.push(new MirNum(item.value as number));
                                break;
                            }
                            case AbcLitType.STRING: {
                                items.push(new MirStr(item.value as string));
                                break;
                            }
                            default: {
                                Asserts.unreachable(`${inst.toString()}: create array with buffer`);
                            }
                        }
                    }
                    this.regs.acc = this.mirBlock.push(new MirArray(items));
                    break;
                }
                case AbcOp.CREATEOBJECTWITHBUFFER: {
                    let buffer = inst.getLitArray(0);
                    let properties: MirStmt[] = [];
                    for (let [index, lit] of buffer.entries()) {
                        switch (lit.litType) {
                            case AbcLitType.NULL_VALUE:
                            case AbcLitType.INT:
                            case AbcLitType.UINT:
                            case AbcLitType.FLOAT: {
                                properties.push(new MirNum(lit.value as number));
                                break;
                            }
                            case AbcLitType.STRING: {
                                properties.push(new MirStr(lit.value as string));
                                break;
                            }
                            case AbcLitType.METHOD: {
                                let shortName: string = lit.value as string;
                                DebugAsserts.assert(index + 1 < buffer.length, "index + 1 < lits.length");
                                DebugAsserts.assert(buffer[index + 1].litType == AbcLitType.METHOD_AFFILIATE, "lits[index + 1].litType == AbcLitType.METHOD_AFFILIATE");
                                let affiliate: number = buffer[index + 1].value as number;
                                // 替换ctFunc的最后一个字符串
                                let name: string = this.funcBuilder.abcFunc().name.replace(/([^\.]+)$/g, shortName);
                                let func: MirFunc = this.funcBuilder.defFuncByName(name, currentIndex);
                                this.funcBuilder.addSubFunc(func);
                                let method = this.mirBlock.push(new MirDefFunc(func, affiliate));
                                properties.push(method);
                                break;
                            }
                            case AbcLitType.METHOD_AFFILIATE: {
                                break;
                            }
                            default: {
                                Asserts.unreachable(`${inst.toString()}: create object with buffer`);
                            }
                        }
                    }
                    this.regs.acc = this.mirBlock.push(new MirObject(properties));
                    break;
                }
                case AbcOp.CREATEREGEXPWITHLITERAL: {
                    let regexStr = inst.getStr(0);
                    let modifier = inst.imms[1];
                    this.regs.acc = this.mirBlock.push(new MirRegex(regexStr, modifier));
                    break;
                }
                case AbcOp.CREATEOBJECTWITHEXCLUDEDKEYS:
                case AbcOp.WIDE_CREATEOBJECTWITHEXCLUDEDKEYS: {
                    let range = inst.imms[0];
                    let obj = this.regs.getReg(inst.regs[0]);
                    let begin = inst.regs[1];
                    let excludes = [];
                    for (let i = 0; i <= range; i++) {
                        excludes.push(this.regs.getReg(begin + i));
                    }
                    this.regs.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.CreateObjectWithExcludedKeys, [obj, ...excludes]));
                    break;
                }
                case AbcOp.CREATEGENERATOROBJ: {
                    let funcObj = this.regs.getReg(inst.regs[0]);
                    this.regs.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.CreateGeneratorObj, [funcObj]));
                    break;
                }
                case AbcOp.CREATEASYNCGENERATOROBJ: {
                    let funcObj = this.regs.getReg(inst.regs[0]);
                    this.regs.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.CreateAsyncGeneratorObj, [funcObj]));
                    break;
                }
                // ----------------create end----------------
                // ----------------object operation begin----------------
                case AbcOp.DELOBJPROP: {
                    let obj = this.regs.getReg(inst.regs[0]);
                    this.mirBlock.push(new MirBin(MirBinOp.Delete, obj, this.regs.acc));
                    break;
                }
                case AbcOp.COPYDATAPROPERTIES: {
                    let from = this.regs.acc;
                    let to = this.regs.getReg(inst.regs[0]);
                    this.regs.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.CopyDataProperties, [to, from]));
                    break;
                }
                case AbcOp.DEFINEPROPERTYBYNAME:
                case AbcOp.DEFINEFIELDBYNAME: {
                    let obj = this.regs.getReg(inst.regs[0]);
                    let key = new MirStr(inst.getStr(0));
                    let val = this.regs.acc;
                    this.mirBlock.push(new MirSet(obj, key, val));
                    break;
                }
                // ----------------object operation end----------------
                // ----------------copy begin----------------
                case AbcOp.MOV: {
                    let to = inst.regs[0];
                    let from = inst.regs[1];
                    let freg = this.regs.getReg(from);
                    this.regs.setReg(to, freg);
                    break;
                }
                case AbcOp.COPYRESTARGS:
                case AbcOp.WIDE_COPYRESTARGS: {
                    let start = inst.imms[0];
                    DebugAsserts.assert(start == this.funcBuilder.abcFunc().paraNum - 4, "copyrestargs: restargs start is not equal with args length");
                    let restArgs = this.funcBuilder.getOrInitCtx(MirContextSymbol.RestArgs);
                    this.regs.acc = restArgs;
                    // If restArgs is used, the last argument is restArgs
                    let args = this.funcBuilder.args();
                    DebugAsserts.assert(args.length > 0, "args.length > 0");
                    args[args.length - 1] = restArgs;
                    break;
                }
                // ----------------copy end----------------
                // ----------------ld begin----------------
                case AbcOp.LDA: {
                    let reg = inst.regs[0];
                    let val = this.regs.getReg(reg);
                    this.regs.acc = val;
                    break;
                }
                case AbcOp.LDAI:
                case AbcOp.FLDAI: {
                    let val = inst.imms[0];
                    this.regs.acc = new MirNum(val);
                    break;
                }
                case AbcOp.LDUNDEFINED: {
                    this.regs.acc = MirMeta.UNDEFINED;
                    break;
                }
                case AbcOp.LDNULL: {
                    this.regs.acc = MirMeta.NULL;
                    break;
                }
                case AbcOp.LDHOLE: {
                    this.regs.acc = MirMeta.HOLE;
                    break;
                }
                case AbcOp.LDTRUE: {
                    this.regs.acc = MirMeta.TRUE;
                    break;
                }
                case AbcOp.LDFALSE: {
                    this.regs.acc = MirMeta.FALSE;
                    break;
                }
                case AbcOp.LDNAN: {
                    this.regs.acc = MirMeta.NAN;
                    break;
                }
                case AbcOp.LDINFINITY: {
                    this.regs.acc = MirMeta.INFINITY;
                    break;
                }
                case AbcOp.LDGLOBAL: {
                    this.regs.acc = MirMeta.GLOBAL;
                    break;
                }
                case AbcOp.LDSYMBOL: {
                    this.regs.acc = MirMeta.SYMBOL;
                    break;
                }
                case AbcOp.LDNEWTARGET: {
                    this.regs.acc = this.funcBuilder.getOrInitCtx(MirContextSymbol.NewTarget);
                    break;
                }
                case AbcOp.LDTHIS: {
                    this.regs.acc = this.funcBuilder.getOrInitCtx(MirContextSymbol.This);
                    break;
                }
                case AbcOp.LDFUNCTION: {
                    this.regs.acc = this.funcBuilder.getOrInitCtx(MirContextSymbol.FunctionObject);
                    break;
                }
                case AbcOp.GETUNMAPPEDARGS: {
                    this.regs.acc = this.funcBuilder.getOrInitCtx(MirContextSymbol.Arguments);
                    break;
                }
                case AbcOp.LDA_STR: {
                    let str = inst.getStr(0);
                    this.regs.acc = new MirStr(str);
                    break;
                }
                case AbcOp.LDOBJBYNAME: {
                    let obj = this.regs.acc;
                    let key = new MirStr(inst.getStr(0));
                    let getObj = this.mirBlock.push(new MirGet(obj, key));
                    this.regs.acc = getObj;
                    break;
                }
                case AbcOp.LDOBJBYVALUE: {
                    let obj = this.regs.getReg(inst.regs[0]);
                    let key = this.regs.acc;
                    let getObj = this.mirBlock.push(new MirGet(obj, key));
                    this.regs.acc = getObj;
                    break;
                }
                case AbcOp.LDOBJBYINDEX: {
                    let obj = this.regs.acc;
                    let key = new MirNum(inst.imms[1]);
                    let getObj = this.mirBlock.push(new MirGet(obj, key));
                    this.regs.acc = getObj;
                    break;
                }
                case AbcOp.WIDE_LDOBJBYINDEX: {
                    let obj = this.regs.acc;
                    let key = new MirNum(inst.imms[0]);
                    let getObj = this.mirBlock.push(new MirGet(obj, key));
                    this.regs.acc = getObj;
                    break;
                }
                case AbcOp.LDTHISBYNAME: {
                    let key = new MirStr(inst.getStr(0));
                    let this_ = this.funcBuilder.getOrInitCtx(MirContextSymbol.This);
                    let getObj = this.mirBlock.push(new MirGet(this_, key));
                    this.regs.acc = getObj;
                    break;
                }
                case AbcOp.LDTHISBYVALUE: {
                    let this_ = this.funcBuilder.getOrInitCtx(MirContextSymbol.This);
                    this.regs.acc = this.mirBlock.push(new MirGet(this_, this.regs.acc));
                    break;
                }
                case AbcOp.LDSUPERBYNAME: {
                    let super_ = this.funcBuilder.getOrInitCtx(MirContextSymbol.Super);
                    let key = new MirStr(inst.getStr(0));
                    this.regs.acc = this.mirBlock.push(new MirGetSuper(super_, key, this.regs.acc));
                    break;
                }
                case AbcOp.LDSUPERBYVALUE: {
                    let super_ = this.funcBuilder.getOrInitCtx(MirContextSymbol.Super);
                    let accessorThis = this.regs.getReg(inst.regs[0]);
                    this.regs.acc = this.mirBlock.push(new MirGetSuper(super_, this.regs.acc, accessorThis));
                    break;
                }
                case AbcOp.LDLEXVAR:
                case AbcOp.WIDE_LDLEXVAR: {
                    let level = inst.imms[0];
                    let slot = inst.imms[1];
                    let env = this.lexStack().getTop(level)
                    let val = env.getSlot(slot);
                    this.regs.acc = val;
                    break;
                }
                case AbcOp.LDGLOBALVAR: {
                    let key = inst.getStr(0);
                    let global_ = MirMeta.GLOBAL;
                    let getObj = this.mirBlock.push(new MirGet(global_, new MirStr(key)));
                    this.regs.acc = getObj;
                    break;
                }
                case AbcOp.TRYLDGLOBALBYNAME: {
                    let key = inst.getStr(0);
                    let global_ = MirMeta.GLOBAL;
                    let getObj = this.mirBlock.push(new MirGet(global_, new MirStr(key)));
                    this.regs.acc = getObj;
                    // todo: may throw error
                    break;
                }
                case AbcOp.LDEXTERNALMODULEVAR:
                case AbcOp.WIDE_LDEXTERNALMODULEVAR: {
                    let index = inst.imms[0];
                    this.regs.acc = this.funcBuilder.moduleBuilder().getOrInitImportVar(index);
                    break;
                }
                case AbcOp.LDLOCALMODULEVAR:
                case AbcOp.WIDE_LDLOCALMODULEVAR: {
                    let index = inst.imms[0];
                    this.regs.acc = this.funcBuilder.moduleBuilder().getOrInitExportVar(index);
                    break;
                }
                case AbcOp.LDBIGINT: {
                    let val = inst.getStr(0);
                    this.regs.acc = new MirBigInt(BigInt(val));
                    break;
                }
                case AbcOp.LDPRIVATEPROPERTY: {
                    let level = inst.imms[1];
                    let slot = inst.imms[2];
                    let env = this.lexStack().getTop(level)
                    let val = env.getSlot(slot);
                    this.regs.acc = this.mirBlock.push(new MirGet(this.regs.acc, val));
                    break;
                }
                // ----------------ld end----------------
                // ----------------st begin----------------
                case AbcOp.STA: {
                    let reg = inst.regs[0];
                    let val = this.regs.acc;
                    this.regs.setReg(reg, val);
                    break;
                }
                case AbcOp.STLEXVAR:
                case AbcOp.WIDE_STLEXVAR: {
                    let acc = this.regs.acc;
                    let level = inst.imms[0];
                    let slot = inst.imms[1];
                    let env = this.lexStack().getTop(level)
                    let val = env.getSlot(slot);
                    this.mirBlock.push(new MirCopy(val, acc));
                    break;
                }
                case AbcOp.STGLOBALVAR: {
                    let key = new MirStr(inst.getStr(0));
                    this.mirBlock.push(new MirSet(MirMeta.GLOBAL, key, this.regs.acc));
                    break;
                }
                case AbcOp.STMODULEVAR:
                case AbcOp.WIDE_STMODULEVAR: {
                    let index = inst.imms[0];
                    this.mirBlock.push(new MirCopy(this.funcBuilder.moduleBuilder().getOrInitExportVar(index), this.regs.acc));
                    break;
                }
                case AbcOp.STOWNBYNAME: {
                    let obj = this.regs.getReg(inst.regs[0]);
                    let key = new MirStr(inst.getStr(0));
                    this.mirBlock.push(new MirSet(obj, key, this.regs.acc));
                    break;
                }
                case AbcOp.STOWNBYVALUE: {
                    let obj = this.regs.getReg(inst.regs[0]);
                    let key = this.regs.getReg(inst.regs[1]);
                    this.mirBlock.push(new MirSet(obj, key, this.regs.acc));
                    break;
                }
                case AbcOp.STOWNBYINDEX: {
                    let obj = this.regs.getReg(inst.regs[0]);
                    let key = new MirNum(inst.imms[1]);
                    this.mirBlock.push(new MirSet(obj, key, this.regs.acc));
                    break;
                }
                case AbcOp.WIDE_STOWNBYINDEX: {
                    let obj = this.regs.getReg(inst.regs[0]);
                    let key = new MirNum(inst.imms[0]);
                    this.mirBlock.push(new MirSet(obj, key, this.regs.acc));
                    break;
                }
                case AbcOp.STOWNBYNAMEWITHNAMESET: {
                    let obj = this.regs.getReg(inst.regs[0]);
                    let key = inst.getStr(0);
                    this.mirBlock.push(new MirSet(obj, new MirStr(key), this.regs.acc));
                    this.mirBlock.push(new MirInstinct(MirInstinctOp.SetFuncName, [this.regs.acc, new MirStr(key)]));
                    break;
                }
                case AbcOp.STOWNBYVALUEWITHNAMESET: {
                    let obj = this.regs.getReg(inst.regs[0]);
                    let key = this.regs.getReg(inst.regs[1]);
                    this.mirBlock.push(new MirSet(obj, key, this.regs.acc));
                    this.mirBlock.push(new MirInstinct(MirInstinctOp.SetFuncName, [this.regs.acc, key]));
                    break;
                }
                case AbcOp.STOBJBYNAME: {
                    let obj = this.regs.getReg(inst.regs[0]);
                    let key = new MirStr(inst.getStr(0));
                    this.mirBlock.push(new MirSet(obj, key, this.regs.acc));
                    break;
                }
                case AbcOp.STOBJBYVALUE: {
                    let obj = this.regs.getReg(inst.regs[0]);
                    let key = this.regs.getReg(inst.regs[1]);
                    this.mirBlock.push(new MirSet(obj, key, this.regs.acc));
                    break;
                }
                case AbcOp.STOBJBYINDEX: {
                    let obj = this.regs.getReg(inst.regs[0]);
                    let key = new MirNum(inst.imms[1]);
                    this.mirBlock.push(new MirSet(obj, key, this.regs.acc));
                    break;
                }
                case AbcOp.WIDE_STOBJBYINDEX: {
                    let obj = this.regs.getReg(inst.regs[0]);
                    let key = new MirNum(inst.imms[0]);
                    this.mirBlock.push(new MirSet(obj, key, this.regs.acc));
                    break;
                }
                case AbcOp.STTHISBYNAME: {
                    let this_ = this.funcBuilder.getOrInitCtx(MirContextSymbol.This);
                    let key = new MirStr(inst.getStr(0));
                    this.mirBlock.push(new MirSet(this_, key, this.regs.acc));
                    break;
                }
                case AbcOp.STTHISBYVALUE: {
                    let this_ = this.funcBuilder.getOrInitCtx(MirContextSymbol.This);
                    let key = this.regs.getReg(inst.regs[0]);
                    this.mirBlock.push(new MirSet(this_, key, this.regs.acc));
                    break;
                }
                case AbcOp.STSUPERBYVALUE: {
                    let super_ = this.funcBuilder.getOrInitCtx(MirContextSymbol.Super);
                    let accessorThis = this.regs.getReg(inst.regs[0]);
                    let key = this.regs.getReg(inst.regs[1]);
                    this.mirBlock.push(new MirSetSuper(super_, key, this.regs.acc, accessorThis));
                    break;
                }
                case AbcOp.STSUPERBYNAME: {
                    let super_ = this.funcBuilder.getOrInitCtx(MirContextSymbol.Super);
                    let key = new MirStr(inst.getStr(0));
                    let accessorThis = this.regs.getReg(inst.regs[0]);
                    this.mirBlock.push(new MirSetSuper(super_, key, this.regs.acc, accessorThis));
                    break;
                }
                case AbcOp.STCONSTTOGLOBALRECORD:
                case AbcOp.STTOGLOBALRECORD: {
                    let key = inst.getStr(0);
                    let global_ = MirMeta.GLOBAL;
                    this.mirBlock.push(new MirSet(global_, new MirStr(key), this.regs.acc));
                    break;
                }
                case AbcOp.TRYSTGLOBALBYNAME: {
                    let key = inst.getStr(0);
                    let global_ = MirMeta.GLOBAL;
                    this.mirBlock.push(new MirSet(global_, new MirStr(key), this.regs.acc));
                    // todo: may throw error
                    break;
                }
                case AbcOp.STARRAYSPREAD: {
                    let array = this.regs.getReg(inst.regs[0]);
                    let index = this.regs.getReg(inst.regs[1]);
                    this.regs.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.StArraySpread, [array, index, this.regs.acc]));
                    break;
                }
                case AbcOp.STPRIVATEPROPERTY: {
                    let level = inst.imms[1];
                    let slot = inst.imms[2];
                    let obj = this.regs.getReg(inst.regs[0]);
                    let env = this.lexStack().getTop(level)
                    let key = env.getSlot(slot);
                    this.mirBlock.push(new MirSet(obj, key, this.regs.acc));
                    break;
                }
                case AbcOp.SETOBJECTWITHPROTO: {
                    let val = this.regs.getReg(inst.regs[0]);
                    this.mirBlock.push(new MirSet(this.regs.acc, new MirStr("__proto__"), val));
                    break;
                }
                case AbcOp.SETGENERATORSTATE: {
                    let generator = this.regs.acc;
                    let state = inst.imms[0];
                    this.mirBlock.push(new MirInstinct(MirInstinctOp.SetGeneratorState, [generator, new MirNum(state)]));
                    break;
                }
                // ----------------st end----------------
                // ----------------bin begin----------------
                case AbcOp.ADD2: {
                    let val = this.regs.getReg(inst.regs[0]);
                    let add = this.mirBlock.push(new MirBin(MirBinOp.Add, val, this.regs.acc));
                    this.regs.acc = add;
                    break;
                }
                case AbcOp.SUB2: {
                    let val = this.regs.getReg(inst.regs[0]);
                    let sub = this.mirBlock.push(new MirBin(MirBinOp.Sub, val, this.regs.acc));
                    this.regs.acc = sub;
                    break;
                }
                case AbcOp.MUL2: {
                    let val = this.regs.getReg(inst.regs[0]);
                    let mul = this.mirBlock.push(new MirBin(MirBinOp.Mul, val, this.regs.acc));
                    this.regs.acc = mul;
                    break;
                }
                case AbcOp.DIV2: {
                    let val = this.regs.getReg(inst.regs[0]);
                    let div = this.mirBlock.push(new MirBin(MirBinOp.Div, val, this.regs.acc));
                    this.regs.acc = div;
                    break;
                }
                case AbcOp.MOD2: {
                    let val = this.regs.getReg(inst.regs[0]);
                    let mod = this.mirBlock.push(new MirBin(MirBinOp.Mod, val, this.regs.acc));
                    this.regs.acc = mod;
                    break;
                }
                case AbcOp.EQ: {
                    let val = this.regs.getReg(inst.regs[0]);
                    let eq = this.mirBlock.push(new MirBin(MirBinOp.Eq, val, this.regs.acc));
                    this.regs.acc = eq;
                    break;
                }
                case AbcOp.STRICTEQ: {
                    let val = this.regs.getReg(inst.regs[0]);
                    let seq = this.mirBlock.push(new MirBin(MirBinOp.StrictEq, val, this.regs.acc));
                    this.regs.acc = seq;
                    break;
                }
                case AbcOp.NOTEQ: {
                    let val = this.regs.getReg(inst.regs[0]);
                    let neq = this.mirBlock.push(new MirBin(MirBinOp.NotEq, val, this.regs.acc));
                    this.regs.acc = neq;
                    break;
                }
                case AbcOp.STRICTNOTEQ: {
                    let val = this.regs.getReg(inst.regs[0]);
                    let sneq = this.mirBlock.push(new MirBin(MirBinOp.StrictNotEq, val, this.regs.acc));
                    this.regs.acc = sneq;
                    break;
                }
                case AbcOp.LESS: {
                    let val = this.regs.getReg(inst.regs[0]);
                    let less = this.mirBlock.push(new MirBin(MirBinOp.Less, val, this.regs.acc));
                    this.regs.acc = less;
                    break;
                }
                case AbcOp.LESSEQ: {
                    let val = this.regs.getReg(inst.regs[0]);
                    let leq = this.mirBlock.push(new MirBin(MirBinOp.LessEq, val, this.regs.acc));
                    this.regs.acc = leq;
                    break;
                }
                case AbcOp.GREATER: {
                    let val = this.regs.getReg(inst.regs[0]);
                    let gt = this.mirBlock.push(new MirBin(MirBinOp.Greater, val, this.regs.acc));
                    this.regs.acc = gt;
                    break;
                }
                case AbcOp.GREATEREQ: {
                    let val = this.regs.getReg(inst.regs[0]);
                    let geq = this.mirBlock.push(new MirBin(MirBinOp.GreaterEq, val, this.regs.acc));
                    this.regs.acc = geq;
                    break;
                }
                case AbcOp.SHL2: {
                    let val = this.regs.getReg(inst.regs[0]);
                    let shl = this.mirBlock.push(new MirBin(MirBinOp.Shl, val, this.regs.acc));
                    this.regs.acc = shl;
                    break;
                }
                case AbcOp.SHR2: {
                    let val = this.regs.getReg(inst.regs[0]);
                    let shr = this.mirBlock.push(new MirBin(MirBinOp.Shr, val, this.regs.acc));
                    this.regs.acc = shr;
                    break;
                }
                case AbcOp.ASHR2: {
                    let val = this.regs.getReg(inst.regs[0]);
                    let ashr = this.mirBlock.push(new MirBin(MirBinOp.Ashr, val, this.regs.acc));
                    this.regs.acc = ashr;
                    break;
                }
                case AbcOp.AND2: {
                    let val = this.regs.getReg(inst.regs[0]);
                    let and = this.mirBlock.push(new MirBin(MirBinOp.And, val, this.regs.acc));
                    this.regs.acc = and;
                    break;
                }
                case AbcOp.OR2: {
                    let val = this.regs.getReg(inst.regs[0]);
                    let or = this.mirBlock.push(new MirBin(MirBinOp.Or, val, this.regs.acc));
                    this.regs.acc = or;
                    break;
                }
                case AbcOp.XOR2: {
                    let val = this.regs.getReg(inst.regs[0]);
                    let xor = this.mirBlock.push(new MirBin(MirBinOp.Xor, val, this.regs.acc));
                    this.regs.acc = xor;
                    break;
                }
                case AbcOp.EXP: {
                    let val = this.regs.getReg(inst.regs[0]);
                    let exp = this.mirBlock.push(new MirBin(MirBinOp.Exp, val, this.regs.acc));
                    this.regs.acc = exp;
                    break;
                }
                case AbcOp.INC: {
                    let acc = this.regs.acc;
                    let inc = this.mirBlock.push(new MirBin(MirBinOp.Add, acc, new MirNum(1)));
                    this.regs.acc = inc;
                    break;
                }
                case AbcOp.DEC: {
                    let acc = this.regs.acc;
                    let mir = this.mirBlock.push(new MirBin(MirBinOp.Sub, acc, new MirNum(1)));
                    this.regs.acc = mir;
                    break;
                }
                case AbcOp.ISIN: {
                    let acc = this.regs.acc;
                    let val = this.regs.getReg(inst.regs[0]);
                    this.regs.acc = this.mirBlock.push(new MirBin(MirBinOp.IsIn, val, acc));
                    break;
                }
                case AbcOp.TESTIN: {
                    let level = inst.imms[1];
                    let slot = inst.imms[2];
                    let env = this.lexStack().getTop(level)
                    let val = env.getSlot(slot);
                    this.regs.acc = this.mirBlock.push(new MirBin(MirBinOp.IsIn, val, this.regs.acc));
                    break;
                }
                case AbcOp.INSTANCEOF: {
                    let acc = this.regs.acc;
                    let val = this.regs.getReg(inst.regs[0]);
                    this.regs.acc = this.mirBlock.push(new MirBin(MirBinOp.InstanceOf, val, acc));
                    break;
                }
                // ----------------bin end----------------
                // ----------------uni begin----------------
                case AbcOp.NEG: {
                    let acc = this.regs.acc;
                    this.regs.acc = this.mirBlock.push(new MirUni(MirUniOp.Neg, acc));
                    break;
                }
                case AbcOp.NOT: {
                    let acc = this.regs.acc;
                    this.regs.acc = this.mirBlock.push(new MirUni(MirUniOp.Not, acc));
                    break;
                }
                case AbcOp.TYPEOF: {
                    let acc = this.regs.acc;
                    this.regs.acc = this.mirBlock.push(new MirUni(MirUniOp.TypeOf, acc));
                    break;
                }
                case AbcOp.ISFALSE: {
                    let acc = this.regs.acc;
                    this.regs.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.IsFalse, [acc]));
                    break;
                }
                case AbcOp.ISTRUE: {
                    let acc = this.regs.acc;
                    this.regs.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.IsTrue, [acc]));
                    break;
                }
                // ----------------uni end----------------
                // ----------------iter begin----------------
                case AbcOp.GETNEXTPROPNAME: {
                    let iter = this.regs.getReg(inst.regs[0]);
                    this.regs.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.ForInNext, [iter]));
                    break;
                }
                case AbcOp.GETPROPITERATOR: {
                    this.regs.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.ForInIter, [this.regs.acc]));
                    break;
                }
                case AbcOp.GETITERATOR: {
                    this.regs.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.ForOfIter, [this.regs.acc]));
                    break;
                }
                case AbcOp.CLOSEITERATOR: {
                    let arg = this.regs.getReg(inst.regs[0]);
                    this.regs.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.ForOfClose, [arg]));
                    break;
                }
                case AbcOp.GETASYNCITERATOR: {
                    this.regs.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.AsyncForOfIter, [this.regs.acc]));
                    break;
                }
                case AbcOp.CREATEITERRESULTOBJ: {
                    let val = this.regs.getReg(inst.regs[0]);
                    let done = this.regs.getReg(inst.regs[1]);
                    this.regs.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.CreateIterResultObject, [val, done]));
                    break;
                }
                // ----------------iter end----------------
                // ----------------module namespace begin----------------
                case AbcOp.GETMODULENAMESPACE:
                case AbcOp.WIDE_GETMODULENAMESPACE: {
                    let index = new MirNum(inst.imms[0]);
                    this.regs.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.GetModuleNamespace, [index]));
                    break;
                }
                // ----------------module namespace end----------------
                // ----------------generator begin----------------
                case AbcOp.RESUMEGENERATOR: {
                    this.regs.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.GeneratorResume, [this.regs.acc]));
                    break;
                }
                case AbcOp.GETRESUMEMODE: {
                    this.regs.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.GetResumeMode, [this.regs.acc]));
                    break;
                }
                case AbcOp.SUSPENDGENERATOR: {
                    let generator = this.regs.getReg(inst.regs[0]);
                    this.regs.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.GeneratorSuspend, [generator, this.regs.acc]));
                    break;
                }
                // ----------------generator end----------------
                // ----------------special instinct begin----------------
                case AbcOp.GETTEMPLATEOBJECT: {
                    this.regs.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.GetTemplateObject, [this.regs.acc]));
                    break;
                }
                case AbcOp.DYNAMICIMPORT: {
                    this.regs.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.ImportCall, [this.regs.acc]));
                    break;
                }
                // ----------------special insinct end----------------
                // ----------------call runtime begin----------------
                case AbcOp.CALLRUNTIME_NOTIFYCONCURRENTRESULT: {
                    this.mirBlock.push(new MirInstinct(MirInstinctOp.NotifyConcurrentResult, [this.regs.acc]));
                    break;
                }
                case AbcOp.CALLRUNTIME_DEFINEFIELDBYVALUE: {
                    let obj = this.regs.getReg(inst.regs[1]);
                    let key = this.regs.getReg(inst.regs[0]);
                    let val = this.regs.acc;
                    this.mirBlock.push(new MirSet(obj, key, val));
                    break;
                }
                case AbcOp.CALLRUNTIME_DEFINEFIELDBYINDEX: {
                    let obj = this.regs.getReg(inst.regs[0]);
                    let key = new MirNum(inst.imms[1]);
                    let val = this.regs.acc;
                    this.mirBlock.push(new MirSet(obj, key, val));
                    break;
                }
                case AbcOp.CALLRUNTIME_TOPROPERTYKEY: {
                    this.regs.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.ToPropertyKey, [this.regs.acc]));
                    break;
                }
                case AbcOp.CALLRUNTIME_CREATEPRIVATEPROPERTY: {
                    let cnt = inst.imms[0];
                    // todo: add lit array
                    this.mirBlock.push(new MirInstinct(MirInstinctOp.CreatePrivateProperty, [new MirNum(cnt)]))
                    break;
                }
                case AbcOp.CALLRUNTIME_DEFINEPRIVATEPROPERTY: {
                    let level = inst.imms[1];
                    let slot = inst.imms[2];
                    let obj = this.regs.getReg(inst.regs[0]);
                    let env = this.lexStack().getTop(level)
                    let val = env.getSlot(slot);
                    this.mirBlock.push(new MirCopy(val, this.regs.acc));
                    this.mirBlock.push(new MirInstinct(MirInstinctOp.DefinePrivateProperty, [obj, val]));
                    break;
                }
                case AbcOp.CALLRUNTIME_CALLINIT: {
                    let this_ = this.regs.getReg(inst.regs[0]);
                    this.regs.acc = this.mirBlock.push(new MirCallThis(this.regs.acc, this_, []));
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
                case AbcOp.CALLRUNTIME_NEWSENDABLEENV: {
                    Asserts.todo("new sendable env");
                }
                case AbcOp.CALLRUNTIME_WIDENEWSENDABLEENV: {
                    Asserts.todo("wide new sendable env");
                }
                case AbcOp.CALLRUNTIME_LDSENDABLEVAR: {
                    Asserts.todo("ld sendable var");
                }
                case AbcOp.CALLRUNTIME_STSENDABLEVAR: {
                    Asserts.todo("st sendable var");
                }
                case AbcOp.CALLRUNTIME_WIDELDSENDABLEVAR: {
                    Asserts.todo("wide ld sendable var");
                }
                case AbcOp.CALLRUNTIME_WIDESTSENDABLEVAR: {
                    Asserts.todo("wide st sendable var");
                }
                case AbcOp.CALLRUNTIME_ISFALSE: {
                    let acc = this.regs.acc;
                    this.regs.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.IsFalse, [acc]));
                    break;
                }
                case AbcOp.CALLRUNTIME_ISTRUE: {
                    let acc = this.regs.acc;
                    this.regs.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.IsTrue, [acc]));
                    break;
                }
                case AbcOp.CALLRUNTIME_LDLAZYMODULEVAR:
                case AbcOp.CALLRUNTIME_WIDELDLAZYMODULEVAR:
                case AbcOp.CALLRUNTIME_LDLAZYSENDABLEMODULEVAR:
                case AbcOp.CALLRUNTIME_WIDELDLAZYSENDABLEMODULEVAR: {
                    let index = inst.imms[0];
                    this.regs.acc = this.funcBuilder.moduleBuilder().getOrInitImportVar(index);
                    break;
                }
                // ----------------call runtime end----------------
                // ----------------to number begin----------------
                case AbcOp.TONUMBER:
                case AbcOp.TONUMERIC: {
                    Asserts.pass("tonumeric or tonumber");
                    break;
                }
                // ----------------to number end----------------
                // ----------------patch var begin----------------
                case AbcOp.WIDE_LDPATCHVAR: {
                    Asserts.todo("ld patch var");
                }
                case AbcOp.WIDE_STPATCHVAR: {
                    Asserts.todo("st patch var");
                }
                // ----------------patch var end----------------
                // ----------------jump begin----------------
                case AbcOp.JMP: {
                    let target = inst.ids[0];
                    let to: AbcBlock = this.funcBuilder.abcFunc().blockOf(target);
                    let toLabel: MirLabel = this.funcBuilder.getLabel(to);
                    this.mirBlock.push(new MirGoto(toLabel));
                    DebugAsserts.assert(instIndex == this.abcBlock.insts.length - 1, "jump/branch must be last inst");
                    break;
                }
                case AbcOp.JEQ: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBuilder.abcFunc().blockOf(target);
                    DebugAsserts.assert(this.blockIndex + 1 < this.funcBuilder.abcFunc().blocks.length, "jeq must have false block");
                    let falseBlock = this.funcBuilder.abcFunc().blocks[this.blockIndex + 1];
                    let acc = this.regs.acc;
                    let val = this.regs.getReg(inst.regs[0]);
                    let cond = this.mirBlock.push(new MirBin(MirBinOp.Eq, acc, val));
                    let trueLabel = this.funcBuilder.getLabel(trueBlock);
                    let falseLabel = this.funcBuilder.getLabel(falseBlock);
                    this.mirBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex == this.abcBlock.insts.length - 1, "jump/branch must be last inst");
                    break;
                }
                case AbcOp.JNE: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBuilder.abcFunc().blockOf(target);
                    DebugAsserts.assert(this.blockIndex + 1 < this.funcBuilder.abcFunc().blocks.length, "jne must have false block");
                    let falseBlock = this.funcBuilder.abcFunc().blocks[this.blockIndex + 1];
                    let acc = this.regs.acc;
                    let val = this.regs.getReg(inst.regs[0]);
                    let cond = this.mirBlock.push(new MirBin(MirBinOp.NotEq, acc, val));
                    let trueLabel = this.funcBuilder.getLabel(trueBlock);
                    let falseLabel = this.funcBuilder.getLabel(falseBlock);
                    this.mirBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex == this.abcBlock.insts.length - 1, "jump/branch must be last inst");
                    break;
                }
                case AbcOp.JSTRICTEQ: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBuilder.abcFunc().blockOf(target);
                    DebugAsserts.assert(this.blockIndex + 1 < this.funcBuilder.abcFunc().blocks.length, "jstricteq must have false block");
                    let falseBlock = this.funcBuilder.abcFunc().blocks[this.blockIndex + 1];
                    let acc = this.regs.acc;
                    let val = this.regs.getReg(inst.regs[0]);
                    let cond = this.mirBlock.push(new MirBin(MirBinOp.StrictEq, acc, val));
                    let trueLabel = this.funcBuilder.getLabel(trueBlock);
                    let falseLabel = this.funcBuilder.getLabel(falseBlock);
                    this.mirBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex == this.abcBlock.insts.length - 1, "jump/branch must be last inst");
                    break;
                }
                case AbcOp.JNSTRICTEQ: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBuilder.abcFunc().blockOf(target);
                    DebugAsserts.assert(this.blockIndex + 1 < this.funcBuilder.abcFunc().blocks.length, "jstricteq must have false block");
                    let falseBlock = this.funcBuilder.abcFunc().blocks[this.blockIndex + 1];
                    let acc = this.regs.acc;
                    let val = this.regs.getReg(inst.regs[0]);
                    let cond = this.mirBlock.push(new MirBin(MirBinOp.StrictNotEq, acc, val));
                    let trueLabel = this.funcBuilder.getLabel(trueBlock);
                    let falseLabel = this.funcBuilder.getLabel(falseBlock);
                    this.mirBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex == this.abcBlock.insts.length - 1, "jump/branch must be last inst");
                    break;
                }
                case AbcOp.JNEZ: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBuilder.abcFunc().blockOf(target);
                    DebugAsserts.assert(this.blockIndex + 1 < this.funcBuilder.abcFunc().blocks.length, "jnez must have false block");
                    let falseBlock = this.funcBuilder.abcFunc().blocks[this.blockIndex + 1];
                    let acc = this.regs.acc;
                    let cond = this.mirBlock.push(new MirBin(MirBinOp.NotEq, acc, new MirNum(0)));
                    let trueLabel = this.funcBuilder.getLabel(trueBlock);
                    let falseLabel = this.funcBuilder.getLabel(falseBlock);
                    this.mirBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex == this.abcBlock.insts.length - 1, "jump/branch must be last inst");
                    break;
                }
                case AbcOp.JEQZ: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBuilder.abcFunc().blockOf(target);
                    DebugAsserts.assert(this.blockIndex + 1 < this.funcBuilder.abcFunc().blocks.length, "jeqz must have false block");
                    let falseBlock = this.funcBuilder.abcFunc().blocks[this.blockIndex + 1];
                    let acc = this.regs.acc;
                    let cond = this.mirBlock.push(new MirBin(MirBinOp.Eq, acc, new MirNum(0)));
                    let trueLabel = this.funcBuilder.getLabel(trueBlock);
                    let falseLabel = this.funcBuilder.getLabel(falseBlock);
                    this.mirBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex == this.abcBlock.insts.length - 1, "jump/branch must be last inst");
                    break;
                }
                case AbcOp.JSTRICTEQZ: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBuilder.abcFunc().blockOf(target);
                    DebugAsserts.assert(this.blockIndex + 1 < this.funcBuilder.abcFunc().blocks.length, "jstricteqz must have false block");
                    let falseBlock = this.funcBuilder.abcFunc().blocks[this.blockIndex + 1];
                    let acc = this.regs.acc;
                    let cond = this.mirBlock.push(new MirBin(MirBinOp.StrictEq, acc, new MirNum(0)));
                    let trueLabel = this.funcBuilder.getLabel(trueBlock);
                    let falseLabel = this.funcBuilder.getLabel(falseBlock);
                    this.mirBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex == this.abcBlock.insts.length - 1, "jump/branch must be last inst");
                    break;
                }
                case AbcOp.JNSTRICTEQZ: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBuilder.abcFunc().blockOf(target);
                    DebugAsserts.assert(this.blockIndex + 1 < this.funcBuilder.abcFunc().blocks.length, "jnstricteqz must have false block");
                    let falseBlock = this.funcBuilder.abcFunc().blocks[this.blockIndex + 1];
                    let acc = this.regs.acc;
                    let cond = this.mirBlock.push(new MirBin(MirBinOp.StrictNotEq, acc, new MirNum(0)));
                    let trueLabel = this.funcBuilder.getLabel(trueBlock);
                    let falseLabel = this.funcBuilder.getLabel(falseBlock);
                    this.mirBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex == this.abcBlock.insts.length - 1, "jump/branch must be last inst");
                    break;
                }
                case AbcOp.JEQNULL: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBuilder.abcFunc().blockOf(target);
                    DebugAsserts.assert(this.blockIndex + 1 < this.funcBuilder.abcFunc().blocks.length, "jeqnull must have false block");
                    let falseBlock = this.funcBuilder.abcFunc().blocks[this.blockIndex + 1];
                    let acc = this.regs.acc;
                    let cond = this.mirBlock.push(new MirBin(MirBinOp.Eq, acc, MirMeta.NULL));
                    let trueLabel = this.funcBuilder.getLabel(trueBlock);
                    let falseLabel = this.funcBuilder.getLabel(falseBlock);
                    this.mirBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex == this.abcBlock.insts.length - 1, "jump/branch must be last inst");
                    break;
                }
                case AbcOp.JNENULL: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBuilder.abcFunc().blockOf(target);
                    DebugAsserts.assert(this.blockIndex + 1 < this.funcBuilder.abcFunc().blocks.length, "jnenull must have false block");
                    let falseBlock = this.funcBuilder.abcFunc().blocks[this.blockIndex + 1];
                    let acc = this.regs.acc;
                    let cond = this.mirBlock.push(new MirBin(MirBinOp.NotEq, acc, MirMeta.NULL));
                    let trueLabel = this.funcBuilder.getLabel(trueBlock);
                    let falseLabel = this.funcBuilder.getLabel(falseBlock);
                    this.mirBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex == this.abcBlock.insts.length - 1, "jump/branch must be last inst");
                    break;
                }
                case AbcOp.JSTRICTEQNULL: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBuilder.abcFunc().blockOf(target);
                    DebugAsserts.assert(this.blockIndex + 1 < this.funcBuilder.abcFunc().blocks.length, "jstricteqnull must have false block");
                    let falseBlock = this.funcBuilder.abcFunc().blocks[this.blockIndex + 1];
                    let acc = this.regs.acc;
                    let cond = this.mirBlock.push(new MirBin(MirBinOp.StrictEq, acc, MirMeta.NULL));
                    let trueLabel = this.funcBuilder.getLabel(trueBlock);
                    let falseLabel = this.funcBuilder.getLabel(falseBlock);
                    this.mirBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex == this.abcBlock.insts.length - 1, "jump/branch must be last inst");
                    break;
                }
                case AbcOp.JNSTRICTEQNULL: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBuilder.abcFunc().blockOf(target);
                    DebugAsserts.assert(this.blockIndex + 1 < this.funcBuilder.abcFunc().blocks.length, "jnstricteqnull must have false block");
                    let falseBlock = this.funcBuilder.abcFunc().blocks[this.blockIndex + 1];
                    let acc = this.regs.acc;
                    let cond = this.mirBlock.push(new MirBin(MirBinOp.StrictNotEq, acc, MirMeta.NULL));
                    let trueLabel = this.funcBuilder.getLabel(trueBlock);
                    let falseLabel = this.funcBuilder.getLabel(falseBlock);
                    this.mirBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex == this.abcBlock.insts.length - 1, "jump/branch must be last inst");
                    break;
                }
                case AbcOp.JEQUNDEFINED: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBuilder.abcFunc().blockOf(target);
                    DebugAsserts.assert(this.blockIndex + 1 < this.funcBuilder.abcFunc().blocks.length, "jequndefined must have false block");
                    let falseBlock = this.funcBuilder.abcFunc().blocks[this.blockIndex + 1];
                    let acc = this.regs.acc;
                    let cond = this.mirBlock.push(new MirBin(MirBinOp.Eq, acc, MirMeta.UNDEFINED));
                    let trueLabel = this.funcBuilder.getLabel(trueBlock);
                    let falseLabel = this.funcBuilder.getLabel(falseBlock);
                    this.mirBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex == this.abcBlock.insts.length - 1, "jump/branch must be last inst");
                    break;
                }
                case AbcOp.JNEUNDEFINED: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBuilder.abcFunc().blockOf(target);
                    DebugAsserts.assert(this.blockIndex + 1 < this.funcBuilder.abcFunc().blocks.length, "jneundefined must have false block");
                    let falseBlock = this.funcBuilder.abcFunc().blocks[this.blockIndex + 1];
                    let acc = this.regs.acc;
                    let cond = this.mirBlock.push(new MirBin(MirBinOp.NotEq, acc, MirMeta.UNDEFINED));
                    let trueLabel = this.funcBuilder.getLabel(trueBlock);
                    let falseLabel = this.funcBuilder.getLabel(falseBlock);
                    this.mirBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex == this.abcBlock.insts.length - 1, "jump/branch must be last inst");
                    break;
                }
                case AbcOp.JSTRICTEQUNDEFINED: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBuilder.abcFunc().blockOf(target);
                    DebugAsserts.assert(this.blockIndex + 1 < this.funcBuilder.abcFunc().blocks.length, "jstrictequndefined must have false block");
                    let falseBlock = this.funcBuilder.abcFunc().blocks[this.blockIndex + 1];
                    let acc = this.regs.acc;
                    let cond = this.mirBlock.push(new MirBin(MirBinOp.StrictEq, acc, MirMeta.UNDEFINED));
                    let trueLabel = this.funcBuilder.getLabel(trueBlock);
                    let falseLabel = this.funcBuilder.getLabel(falseBlock);
                    this.mirBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex == this.abcBlock.insts.length - 1, "jump/branch must be last inst");
                    break;
                }
                case AbcOp.JNSTRICTEQUNDEFINED: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBuilder.abcFunc().blockOf(target);
                    DebugAsserts.assert(this.blockIndex + 1 < this.funcBuilder.abcFunc().blocks.length, "jnstrictequndefined must have false block");
                    let falseBlock = this.funcBuilder.abcFunc().blocks[this.blockIndex + 1];
                    let acc = this.regs.acc;
                    let cond = this.mirBlock.push(new MirBin(MirBinOp.StrictNotEq, acc, MirMeta.UNDEFINED));
                    let trueLabel = this.funcBuilder.getLabel(trueBlock);
                    let falseLabel = this.funcBuilder.getLabel(falseBlock);
                    this.mirBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex == this.abcBlock.insts.length - 1, "jump/branch must be last inst");
                    break;
                }
                // ----------------jump end----------------
                // ----------------define func begin----------------
                case AbcOp.DEFINEMETHOD: {
                    let methodSign: string = inst.getMethod(0);
                    let method: MirFunc = this.funcBuilder.defFuncBySign(methodSign, currentIndex);
                    this.funcBuilder.addSubFunc(method);
                    let mirDefFunc: MirDefFunc = this.mirBlock.push(new MirDefFunc(method, 0)) as MirDefFunc;
                    // todo: set mirfunc.HomeObject
                    // arkBlock.push(new MirSet(mirFunc, new MirStr("HomeObject"), regs.acc));
                    this.regs.acc = mirDefFunc;
                    break;
                }
                case AbcOp.DEFINEFUNC: {
                    let methodSign = inst.getMethod(0);
                    let func: MirFunc = this.funcBuilder.defFuncBySign(methodSign, currentIndex);
                    this.funcBuilder.addSubFunc(func);
                    let mirDefFunc: MirDefFunc = this.mirBlock.push(new MirDefFunc(func, 0)) as MirDefFunc;
                    this.regs.acc = mirDefFunc;
                    break;
                }
                case AbcOp.DEFINEGETTERSETTERBYVALUE: {
                    let obj = this.regs.getReg(inst.regs[0]);
                    let key = this.regs.getReg(inst.regs[1]);
                    let getter = this.regs.getReg(inst.regs[2]);
                    let setter = this.regs.getReg(inst.regs[3]);
                    let mirAccessor = this.mirBlock.push(new MirAccessor(obj, key, getter, setter));
                    this.regs.acc = mirAccessor;
                    break;
                }
                // ----------------define func end----------------
                // ----------------define class begin----------------
                case AbcOp.DEFINECLASSWITHBUFFER: {
                    let clsBuilder = new ClassBuilder(this.funcBuilder, inst.imms[1], currentIndex);
                    let mirClass: MirClass = clsBuilder.parseLits(inst.getMethod(0), inst.getLitArray(1));
                    let parentClass: MirStmt = this.regs.getReg(inst.regs[0]);
                    let mirDefClass: MirDefClass = new MirDefClass(mirClass, parentClass);
                    this.regs.acc = this.mirBlock.push(mirDefClass);
                    this.funcBuilder.classDefines().add(mirDefClass);
                    break;
                }
                // ----------------define class end----------------
                // ----------------call begin----------------
                case AbcOp.CALLTHIS0: {
                    let target = this.regs.acc;
                    let this_ = this.regs.getReg(inst.regs[0]);
                    this.regs.acc = this.mirBlock.push(new MirCallThis(target, this_, []));;
                    break;
                }
                case AbcOp.CALLTHIS1: {
                    let target = this.regs.acc;
                    let this_ = this.regs.getReg(inst.regs[0]);
                    let arg = this.regs.getReg(inst.regs[1]);
                    this.regs.acc = this.mirBlock.push(new MirCallThis(target, this_, [arg]));
                    break;
                }
                case AbcOp.CALLTHIS2: {
                    let target = this.regs.acc;
                    let this_ = this.regs.getReg(inst.regs[0]);
                    let args = [this.regs.getReg(inst.regs[1]), this.regs.getReg(inst.regs[2])];
                    this.regs.acc = this.mirBlock.push(new MirCallThis(target, this_, args));
                    break;
                }
                case AbcOp.CALLTHIS3: {
                    let target = this.regs.acc;
                    let this_ = this.regs.getReg(inst.regs[0]);
                    let args = [this.regs.getReg(inst.regs[1]), this.regs.getReg(inst.regs[2]), this.regs.getReg(inst.regs[3])];
                    this.regs.acc = this.mirBlock.push(new MirCallThis(target, this_, args));;
                    break;
                }
                case AbcOp.APPLY: {
                    let target = this.regs.acc;
                    let this_ = this.regs.getReg(inst.regs[0]);
                    let args = this.regs.getReg(inst.regs[1]);
                    this.regs.acc = this.mirBlock.push(new MirApply(target, this_, args));
                    break;
                }
                case AbcOp.CALLTHISRANGE: {
                    let target = this.regs.acc;
                    let this_ = inst.regs[0];
                    let argNum = inst.imms[1];
                    let args: MirStmt[] = [];
                    for (let i = 1; i <= argNum; i++) {
                        args.push(this.regs.getReg(this_ + i));
                    }
                    this.regs.acc = this.mirBlock.push(new MirCallThis(target, this.regs.getReg(this_), args));
                    break;
                }
                case AbcOp.WIDE_CALLTHISRANGE: {
                    let target = this.regs.acc;
                    let this_ = inst.regs[0];
                    let argNum = inst.imms[0];
                    let args: MirStmt[] = [];
                    for (let i = 1; i <= argNum; i++) {
                        args.push(this.regs.getReg(this_ + i));
                    }
                    this.regs.acc = this.mirBlock.push(new MirCallThis(target, this.regs.getReg(this_), args));
                    break;
                }
                case AbcOp.CALLARG0: {
                    let target = this.regs.acc;
                    this.regs.acc = this.mirBlock.push(new MirCall(target, []));
                    break;
                }
                case AbcOp.CALLARG1: {
                    let target = this.regs.acc;
                    let arg = this.regs.getReg(inst.regs[0]);
                    this.regs.acc = this.mirBlock.push(new MirCall(target, [arg]));
                    break;
                }
                case AbcOp.CALLARGS2: {
                    let target = this.regs.acc;
                    let args = [this.regs.getReg(inst.regs[0]), this.regs.getReg(inst.regs[1])];
                    this.regs.acc = this.mirBlock.push(new MirCall(target, args));
                    break;
                }
                case AbcOp.CALLARGS3: {
                    let target = this.regs.acc;
                    let args = [this.regs.getReg(inst.regs[0]), this.regs.getReg(inst.regs[1]), this.regs.getReg(inst.regs[2])];
                    this.regs.acc = this.mirBlock.push(new MirCall(target, args));
                    break;
                }
                case AbcOp.CALLRANGE: {
                    let target = this.regs.acc;
                    let argStart = inst.regs[0];
                    let argNum = inst.imms[1];
                    let args: MirStmt[] = [];
                    for (let i = 0; i < argNum; i++) {
                        let arg = this.regs.getReg(argStart + i);
                        args.push(arg);
                    }
                    this.regs.acc = this.mirBlock.push(new MirCall(target, args));
                    break;
                }
                case AbcOp.WIDE_CALLRANGE: {
                    let target = this.regs.acc;
                    let argStart = inst.regs[0];
                    let argNum = inst.imms[0];
                    let args: MirStmt[] = [];
                    for (let i = 0; i < argNum; i++) {
                        let arg = this.regs.getReg(argStart + i);
                        args.push(arg);
                    }
                    this.regs.acc = this.mirBlock.push(new MirCall(target, args));
                    break;
                }
                case AbcOp.SUPERCALLTHISRANGE: {
                    let argStart = inst.regs[0];
                    let argNum = inst.imms[1];
                    let args: MirStmt[] = [];
                    for (let i = 0; i < argNum; i++) {
                        args.push(this.regs.getReg(argStart + i));
                    }
                    this.regs.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.SuperCallThis, args));
                    break;
                }
                case AbcOp.WIDE_SUPERCALLTHISRANGE: {
                    let argStart = inst.regs[0];
                    let argNum = inst.imms[0];
                    let args: MirStmt[] = [];
                    for (let i = 0; i < argNum; i++) {
                        args.push(this.regs.getReg(argStart + i));
                    }
                    this.regs.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.SuperCallThis, args));
                    break;
                }
                case AbcOp.SUPERCALLSPREAD: {
                    let args = this.regs.getReg(inst.regs[0]);
                    this.regs.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.SuperCall, [this.regs.acc, args]));
                    break;
                }
                case AbcOp.SUPERCALLARROWRANGE: {
                    let argStart = inst.regs[0];
                    let argNum = inst.imms[1];
                    let args: MirStmt[] = [];
                    for (let i = 0; i < argNum; i++) {
                        args.push(this.regs.getReg(argStart + i));
                    }
                    this.regs.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.SuperCall, [this.regs.acc, ...args]));
                    break;
                }
                case AbcOp.WIDE_SUPERCALLARROWRANGE: {
                    let argStart = inst.regs[0];
                    let argNum = inst.imms[0];
                    let args: MirStmt[] = [];
                    for (let i = 0; i < argNum; i++) {
                        args.push(this.regs.getReg(argStart + i));
                    }
                    this.regs.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.SuperCall, [this.regs.acc, ...args]));
                    break;
                }
                // ----------------call end----------------
                // ----------------async begin----------------
                case AbcOp.ASYNCFUNCTIONRESOLVE: {
                    let asyncFunc = this.regs.getReg(inst.regs[0]);
                    let value = this.regs.acc;
                    this.regs.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.AsyncFunctionResolve, [asyncFunc, value]));
                    break;
                }
                case AbcOp.ASYNCFUNCTIONREJECT: {
                    let asyncFunc = this.regs.getReg(inst.regs[0]);
                    let value = this.regs.acc;
                    this.regs.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.AsyncFunctionReject, [asyncFunc, value]));
                    break;
                }
                case AbcOp.ASYNCGENERATORREJECT: {
                    let generator = this.regs.getReg(inst.regs[0]);
                    let error = this.regs.acc;
                    this.regs.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.AsyncGeneratorReject, [generator, error]));
                    break;
                }
                case AbcOp.ASYNCFUNCTIONENTER: {
                    this.regs.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.AsyncFunctionEnter, []));
                    break;
                }
                case AbcOp.ASYNCGENERATORRESOLVE: {
                    let generator = this.regs.getReg(inst.regs[0]);
                    let value = this.regs.getReg(inst.regs[1]);
                    let done = this.regs.getReg(inst.regs[2]);
                    this.regs.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.AsyncGeneratorResolve, [generator, value, done]));
                    break;
                }
                case AbcOp.ASYNCFUNCTIONAWAITUNCAUGHT: {
                    let func = this.regs.getReg(inst.regs[0]);
                    this.regs.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.AwaitExpression, [func, this.regs.acc]));
                    break;
                }
                // ----------------async end----------------
                case AbcOp.DEBUGGER: {
                    Asserts.pass("debugger");
                    break;
                }
                case AbcOp.NOP: {
                    Asserts.pass("nop");
                    break;
                }
                // ----------------throw if begin----------------
                case AbcOp.THROW_IFSUPERNOTCORRECTCALL:
                case AbcOp.THROW_UNDEFINEDIFHOLEWITHNAME:
                case AbcOp.THROW_IFNOTOBJECT:
                case AbcOp.THROW_UNDEFINEDIFHOLE: {
                    // pass
                    Asserts.pass("throw if");
                    break;
                }
                // ----------------throw if end----------------
                // ----------------throw begin----------------
                case AbcOp.THROW: {
                    let value = this.regs.acc;
                    this.mirBlock.push(new MirThrow(value));
                    break;
                }
                case AbcOp.THROW_NOTEXISTS: {
                    this.mirBlock.push(new MirThrow(MirError.NOT_EXIST));
                    break;
                }
                case AbcOp.THROW_PATTERNNONCOERCIBLE: {
                    this.mirBlock.push(new MirThrow(MirError.PATTERN_NON_COERCIBLE));
                    break;
                }
                case AbcOp.THROW_DELETESUPERPROPERTY: {
                    this.mirBlock.push(new MirThrow(MirError.DELETE_SUPER_PROPERTY));
                    break;
                }
                case AbcOp.THROW_CONSTASSIGNMENT: {
                    this.mirBlock.push(new MirThrow(MirError.CONST_ASSIGNMENT));
                    break;
                }
                // ----------------throw end----------------
                // ----------------return begin----------------
                case AbcOp.RETURNUNDEFINED: {
                    this.mirBlock.push(new MirRet(MirMeta.UNDEFINED));
                    break;
                }
                case AbcOp.RETURN: {
                    this.mirBlock.push(new MirRet(this.regs.acc));
                    break;
                }
                // ----------------return end----------------
                default: {
                    Asserts.todo(`unimplement ${inst}`);
                }
            }
        }
        return new BuildBlockResult(this.regs, this.mirBlock);
    }
}