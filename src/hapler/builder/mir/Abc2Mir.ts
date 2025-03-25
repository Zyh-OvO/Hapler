import { AbcOp } from "../../model/abc/AbcOp";
import { MirBinOp, MirContextSymbol, MirInstinctOp, MirUniOp } from "../../model/mir/MirOp";
import { MirBlock } from "../../model/mir/MirBlock";
import { MirAccessor, MirBin, MirCallThis, MirDefClass, MirCond, MirCopy, MirDefFunc, MirGet, MirGoto, MirInstinct, MirMeta, MirNum, MirReg, MirRet, MirSet, MirStmt, MirStr, MirObject, MirArray, MirUni, MirCall, MirGetSuper, MirNew, MirRegex, MirSetSuper, MirBigInt, MirThrow, MirError, MirLabel, MirApply } from "../../model/mir/Mir";
import { DebugAsserts } from "../../utils/DebugAsserts";
import { LexStack } from "./LexStack";
import { Asserts } from "../../utils/Asserts";
import { AbcBlock } from "../../model/abc/AbcBlock";
import { MirClass } from "../../model/mir/MirClass";
import { FuncBuilder } from "./FuncBuilder";
import { ClassBuilder } from "./ClassBuilder";
import { AbcLitType } from "../../model/abc/AbcInst";
import Logger, { LOG_MODULE_TYPE } from '../../utils/logger';

const logger = Logger.getLogger(LOG_MODULE_TYPE.ABC2ARKIR, 'Abc2Mir');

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

    private getOrInit(index: number): MirStmt {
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
    funcBuilder: FuncBuilder;
    defIndex: number;
    constructor(funcBuilder: FuncBuilder, defIndex: number) {
        this.funcBuilder = funcBuilder;
        this.defIndex = defIndex;
    }

    lexStack(): LexStack {
        return this.funcBuilder.lexStack();
    }

    setArg(abcBlock: AbcBlock, value: MirStmt[]): BuildBlock {
        let mirBlock = new MirBlock(abcBlock.label);
        let regs = new BlockRegs(this.funcBuilder.regNum(), this.funcBuilder.paraNum(), mirBlock);
        for (let i = 0; i < value.length; i++) {
            regs.setArg(i, value[i]);
        }
        return new BuildBlock(regs, mirBlock);
    }

    abc2Mir(blockIndex: number, abcBlock: AbcBlock): BuildBlock {
        // let currentIndex = this.defIndex + abcBlock.index;
        // currentIndex表示的是当前词法环境的层级，最小为0，且每一层级可能有多个词法环境
        let currentIndex = this.defIndex;
        // this.lexStack().resetTop(currentIndex);
        let mirBlock = new MirBlock(abcBlock.label);
        let regs = new BlockRegs(this.funcBuilder.regNum(), this.funcBuilder.paraNum(), mirBlock);
        for (let [instIndex, inst] of abcBlock.insts.entries()) {
            switch (inst.op) {
                // ----------------lexenv begin----------------
                case AbcOp.NEWLEXENV:
                case AbcOp.NEWLEXENVWITHNAME:
                case AbcOp.WIDE_NEWLEXENV:
                case AbcOp.WIDE_NEWLEXENVWITHNAME: {
                    // num of slots in lexenv
                    let num = inst.imms[0];
                    this.lexStack().addEnv(this.funcBuilder.id(), num);
                    currentIndex += 1;
                    regs.acc = MirMeta.LEXENV;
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
                    let classObj = regs.getReg(inst.regs[0]);
                    let args = [];
                    for (let i = 1; i < paraNum; i++) {
                        args.push(regs.getReg(inst.regs[0] + i));
                    }
                    regs.acc = mirBlock.push(new MirNew(classObj, args));
                    break;
                }
                case AbcOp.WIDE_NEWOBJRANGE: {
                    let paraNum = inst.imms[0];
                    let classObj = regs.getReg(inst.regs[0]);
                    let args = [];
                    for (let i = 1; i < paraNum; i++) {
                        args.push(regs.getReg(inst.regs[0] + i));
                    }
                    regs.acc = mirBlock.push(new MirNew(classObj, args));
                    break;
                }
                case AbcOp.NEWOBJAPPLY: {
                    let classObj = regs.getReg(inst.regs[0]);
                    let args = [regs.acc];
                    regs.acc = mirBlock.push(new MirNew(classObj, args));
                    break;
                }
                // ----------------new end----------------
                // ----------------create begin----------------
                case AbcOp.CREATEEMPTYOBJECT: {
                    regs.acc = mirBlock.push(new MirObject([]));
                    break;
                }
                case AbcOp.CREATEEMPTYARRAY: {
                    regs.acc = mirBlock.push(new MirArray([]));
                    break;
                }
                case AbcOp.CREATEARRAYWITHBUFFER: {
                    let buffer = inst.getLitArray(0);
                    let items: MirStmt[] = [];
                    for (let item of buffer) {
                        switch (item.litType) {
                            case AbcLitType.INT: {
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
                    regs.acc = mirBlock.push(new MirArray(items));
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
                                let method = mirBlock.push(new MirDefFunc(this.funcBuilder.defFuncByName(name, currentIndex), affiliate));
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
                    regs.acc = mirBlock.push(new MirObject(properties));
                    break;
                }
                case AbcOp.CREATEREGEXPWITHLITERAL: {
                    let regexStr = inst.getStr(0);
                    let modifier = inst.imms[1];
                    regs.acc = mirBlock.push(new MirRegex(regexStr, modifier));
                    break;
                }
                case AbcOp.CREATEOBJECTWITHEXCLUDEDKEYS:
                case AbcOp.WIDE_CREATEOBJECTWITHEXCLUDEDKEYS: {
                    let range = inst.imms[0];
                    let obj = regs.getReg(inst.regs[0]);
                    let begin = inst.regs[1];
                    let excludes = [];
                    for (let i = 0; i <= range; i++) {
                        excludes.push(regs.getReg(begin + i));
                    }
                    regs.acc = mirBlock.push(new MirInstinct(MirInstinctOp.CreateObjectWithExcludedKeys, [obj, ...excludes]));
                    break;
                }
                case AbcOp.CREATEITERRESULTOBJ: {
                    let val = regs.getReg(inst.regs[0]);
                    let done = regs.getReg(inst.regs[1]);
                    regs.acc = mirBlock.push(new MirInstinct(MirInstinctOp.CreateIterResultObject, [val, done]));
                    break;
                }
                case AbcOp.CREATEGENERATOROBJ: {
                    let funcObj = regs.getReg(inst.regs[0]);
                    regs.acc = mirBlock.push(new MirInstinct(MirInstinctOp.CreateGeneratorObj, [funcObj]));
                    break;
                }
                case AbcOp.CREATEASYNCGENERATOROBJ: {
                    let funcObj = regs.getReg(inst.regs[0]);
                    regs.acc = mirBlock.push(new MirInstinct(MirInstinctOp.CreateAsyncGeneratorObj, [funcObj]));
                    break;
                }
                // ----------------create end----------------
                // ----------------object operation begin----------------
                case AbcOp.DELOBJPROP: {
                    let obj = regs.getReg(inst.regs[0]);
                    mirBlock.push(new MirBin(MirBinOp.Delete, obj, regs.acc));
                    break;
                }
                case AbcOp.COPYDATAPROPERTIES: {
                    let from = regs.acc;
                    let to = regs.getReg(inst.regs[0]);
                    regs.acc = mirBlock.push(new MirInstinct(MirInstinctOp.CopyDataProperties, [to, from]));
                    break;
                }
                case AbcOp.DEFINEPROPERTYBYNAME:
                case AbcOp.DEFINEFIELDBYNAME: {
                    let obj = regs.getReg(inst.regs[0]);
                    let key = new MirStr(inst.getStr(0));
                    let val = regs.acc;
                    mirBlock.push(new MirSet(obj, key, val));
                    break;
                }
                // ----------------object operation end----------------
                // ----------------copy begin----------------
                case AbcOp.MOV: {
                    let to = inst.regs[0];
                    let from = inst.regs[1];
                    let freg = regs.getReg(from);
                    regs.setReg(to, freg);
                    break;
                }
                case AbcOp.COPYRESTARGS:
                case AbcOp.WIDE_COPYRESTARGS: {
                    let start = inst.imms[0];
                    DebugAsserts.assert(start == this.funcBuilder.abcFunc().paraNum - 4, "copyrestargs: restargs start is not equal with args length");
                    let restArgs = this.funcBuilder.getOrInitCtx(MirContextSymbol.RestArgs);
                    regs.acc = restArgs;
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
                    regs.acc = this.funcBuilder.getOrInitCtx(MirContextSymbol.NewTarget);
                    break;
                }
                case AbcOp.LDTHIS: {
                    regs.acc = this.funcBuilder.getOrInitCtx(MirContextSymbol.This);
                    break;
                }
                case AbcOp.LDFUNCTION: {
                    regs.acc = this.funcBuilder.getOrInitCtx(MirContextSymbol.FunctionObject);
                    break;
                }
                case AbcOp.GETUNMAPPEDARGS: {
                    regs.acc = this.funcBuilder.getOrInitCtx(MirContextSymbol.Arguments);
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
                    let getObj = mirBlock.push(new MirGet(obj, key));
                    regs.acc = getObj;
                    break;
                }
                case AbcOp.LDOBJBYVALUE: {
                    let obj = regs.acc;
                    let key = regs.getReg(inst.regs[0]);
                    let getObj = mirBlock.push(new MirGet(obj, key));
                    regs.acc = getObj;
                    break;
                }
                case AbcOp.LDOBJBYINDEX: {
                    let obj = regs.acc;
                    let key = new MirNum(inst.imms[1]);
                    let getObj = mirBlock.push(new MirGet(obj, key));
                    regs.acc = getObj;
                    break;
                }
                case AbcOp.WIDE_LDOBJBYINDEX: {
                    let obj = regs.acc;
                    let key = new MirNum(inst.imms[0]);
                    let getObj = mirBlock.push(new MirGet(obj, key));
                    regs.acc = getObj;
                    break;
                }
                case AbcOp.LDTHISBYNAME: {
                    let key = new MirStr(inst.getStr(0));
                    let this_ = this.funcBuilder.getOrInitCtx(MirContextSymbol.This);
                    let getObj = mirBlock.push(new MirGet(this_, key));
                    regs.acc = getObj;
                    break;
                }
                case AbcOp.LDTHISBYVALUE: {
                    let this_ = this.funcBuilder.getOrInitCtx(MirContextSymbol.This);
                    regs.acc = mirBlock.push(new MirGet(this_, regs.acc));
                    break;
                }
                case AbcOp.LDSUPERBYNAME: {
                    let super_ = this.funcBuilder.getOrInitCtx(MirContextSymbol.Super);
                    let key = new MirStr(inst.getStr(0));
                    regs.acc = mirBlock.push(new MirGetSuper(super_, key, regs.acc));
                    break;
                }
                case AbcOp.LDSUPERBYVALUE: {
                    let super_ = this.funcBuilder.getOrInitCtx(MirContextSymbol.Super);
                    let accessorThis = regs.getReg(inst.regs[0]);
                    regs.acc = mirBlock.push(new MirGetSuper(super_, regs.acc, accessorThis));
                    break;
                }
                case AbcOp.LDLEXVAR:
                case AbcOp.WIDE_LDLEXVAR: {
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
                    let getObj = mirBlock.push(new MirGet(global_, new MirStr(key)));
                    regs.acc = getObj;
                    break;
                }
                case AbcOp.TRYLDGLOBALBYNAME: {
                    let key = inst.getStr(0);
                    let global_ = MirMeta.GLOBAL;
                    let getObj = mirBlock.push(new MirGet(global_, new MirStr(key)));
                    regs.acc = getObj;
                    // todo: may throw error
                    break;
                }
                case AbcOp.LDEXTERNALMODULEVAR:
                case AbcOp.WIDE_LDEXTERNALMODULEVAR: {
                    let index = inst.imms[0];
                    regs.acc = this.funcBuilder.moduleBuilder().getOrInitImportVar(index);
                    break;
                }
                case AbcOp.LDLOCALMODULEVAR:
                case AbcOp.WIDE_LDLOCALMODULEVAR: {
                    let index = inst.imms[0];
                    regs.acc = this.funcBuilder.moduleBuilder().getOrInitExportVar(index);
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
                    regs.acc = mirBlock.push(new MirGet(regs.acc, val));
                    break;
                }
                // ----------------ld end----------------
                // ----------------st begin----------------
                case AbcOp.STA: {
                    let reg = inst.regs[0];
                    let val = regs.acc;
                    regs.setReg(reg, val);
                    break;
                }
                case AbcOp.STLEXVAR:
                case AbcOp.WIDE_STLEXVAR: {
                    let acc = regs.acc;
                    let level = inst.imms[0];
                    let slot = inst.imms[1];
                    let env = this.lexStack().getTop(level)
                    let val = env.getSlot(slot);
                    mirBlock.push(new MirCopy(val, acc));
                    break;
                }
                case AbcOp.STGLOBALVAR: {
                    let key = new MirStr(inst.getStr(0));
                    mirBlock.push(new MirSet(MirMeta.GLOBAL, key, regs.acc));
                    break;
                }
                case AbcOp.STMODULEVAR:
                case AbcOp.WIDE_STMODULEVAR: {
                    let index = inst.imms[0];
                    mirBlock.push(new MirCopy(this.funcBuilder.moduleBuilder().getOrInitExportVar(index), regs.acc));
                    break;
                }
                case AbcOp.STOWNBYNAME: {
                    let obj = regs.getReg(inst.regs[0]);
                    let key = new MirStr(inst.getStr(0));
                    mirBlock.push(new MirSet(obj, key, regs.acc));
                    break;
                }
                case AbcOp.STOWNBYVALUE: {
                    let obj = regs.getReg(inst.regs[0]);
                    let key = regs.getReg(inst.regs[1]);
                    mirBlock.push(new MirSet(obj, key, regs.acc));
                    break;
                }
                case AbcOp.STOWNBYINDEX: {
                    let obj = regs.getReg(inst.regs[0]);
                    let key = new MirNum(inst.imms[1]);
                    mirBlock.push(new MirSet(obj, key, regs.acc));
                    break;
                }
                case AbcOp.WIDE_STOWNBYINDEX: {
                    let obj = regs.getReg(inst.regs[0]);
                    let key = new MirNum(inst.imms[0]);
                    mirBlock.push(new MirSet(obj, key, regs.acc));
                    break;
                }
                case AbcOp.STOWNBYNAMEWITHNAMESET: {
                    let obj = regs.getReg(inst.regs[0]);
                    let key = inst.getStr(0);
                    mirBlock.push(new MirSet(obj, new MirStr(key), regs.acc));
                    mirBlock.push(new MirInstinct(MirInstinctOp.SetFuncName, [regs.acc, new MirStr(key)]));
                    break;
                }
                case AbcOp.STOWNBYVALUEWITHNAMESET: {
                    let obj = regs.getReg(inst.regs[0]);
                    let key = regs.getReg(inst.regs[1]);
                    mirBlock.push(new MirSet(obj, key, regs.acc));
                    mirBlock.push(new MirInstinct(MirInstinctOp.SetFuncName, [regs.acc, key]));
                    break;
                }
                case AbcOp.STOBJBYNAME: {
                    let obj = regs.getReg(inst.regs[0]);
                    let key = new MirStr(inst.getStr(0));
                    mirBlock.push(new MirSet(obj, key, regs.acc));
                    break;
                }
                case AbcOp.STOBJBYVALUE: {
                    let obj = regs.getReg(inst.regs[0]);
                    let key = regs.getReg(inst.regs[1]);
                    mirBlock.push(new MirSet(obj, key, regs.acc));
                    break;
                }
                case AbcOp.STOBJBYINDEX: {
                    let obj = regs.getReg(inst.regs[0]);
                    let key = new MirNum(inst.imms[1]);
                    mirBlock.push(new MirSet(obj, key, regs.acc));
                    break;
                }
                case AbcOp.WIDE_STOBJBYINDEX: {
                    let obj = regs.getReg(inst.regs[0]);
                    let key = new MirNum(inst.imms[0]);
                    mirBlock.push(new MirSet(obj, key, regs.acc));
                    break;
                }
                case AbcOp.STTHISBYNAME: {
                    let this_ = this.funcBuilder.getOrInitCtx(MirContextSymbol.This);
                    let key = new MirStr(inst.getStr(0));
                    mirBlock.push(new MirSet(this_, key, regs.acc));
                    break;
                }
                case AbcOp.STTHISBYVALUE: {
                    let this_ = this.funcBuilder.getOrInitCtx(MirContextSymbol.This);
                    let key = regs.getReg(inst.regs[0]);
                    mirBlock.push(new MirSet(this_, key, regs.acc));
                    break;
                }
                case AbcOp.STSUPERBYVALUE: {
                    let super_ = this.funcBuilder.getOrInitCtx(MirContextSymbol.Super);
                    let accessorThis = regs.getReg(inst.regs[0]);
                    let key = regs.getReg(inst.regs[1]);
                    mirBlock.push(new MirSetSuper(super_, key, regs.acc, accessorThis));
                    break;
                }
                case AbcOp.STSUPERBYNAME: {
                    let super_ = this.funcBuilder.getOrInitCtx(MirContextSymbol.Super);
                    let key = new MirStr(inst.getStr(0));
                    let accessorThis = regs.getReg(inst.regs[0]);
                    mirBlock.push(new MirSetSuper(super_, key, regs.acc, accessorThis));
                    break;
                }
                case AbcOp.STCONSTTOGLOBALRECORD:
                case AbcOp.STTOGLOBALRECORD: {
                    let key = inst.getStr(0);
                    let global_ = MirMeta.GLOBAL;
                    mirBlock.push(new MirSet(global_, new MirStr(key), regs.acc));
                    break;
                }
                case AbcOp.TRYSTGLOBALBYNAME: {
                    let key = inst.getStr(0);
                    let global_ = MirMeta.GLOBAL;
                    mirBlock.push(new MirSet(global_, new MirStr(key), regs.acc));
                    // todo: may throw error
                    break;
                }
                case AbcOp.STARRAYSPREAD: {
                    let array = regs.getReg(inst.regs[0]);
                    let index = regs.getReg(inst.regs[1]);
                    regs.acc = mirBlock.push(new MirInstinct(MirInstinctOp.StArraySpread, [array, index, regs.acc]));
                    break;
                }
                case AbcOp.STPRIVATEPROPERTY: {
                    let level = inst.imms[1];
                    let slot = inst.imms[2];
                    let obj = regs.getReg(inst.regs[0]);
                    let env = this.lexStack().getTop(level)
                    let key = env.getSlot(slot);
                    mirBlock.push(new MirSet(obj, key, regs.acc));
                    break;
                }
                case AbcOp.SETOBJECTWITHPROTO: {
                    let val = regs.getReg(inst.regs[0]);
                    mirBlock.push(new MirSet(regs.acc, new MirStr("__proto__"), val));
                    break;
                }
                case AbcOp.SETGENERATORSTATE: {
                    let generator = regs.acc;
                    let state = inst.imms[0];
                    mirBlock.push(new MirInstinct(MirInstinctOp.SetGeneratorState, [generator, new MirNum(state)]));
                    break;
                }
                // ----------------st end----------------
                // ----------------bin begin----------------
                case AbcOp.ADD2: {
                    let val = regs.getReg(inst.regs[0]);
                    let add = mirBlock.push(new MirBin(MirBinOp.Add, val, regs.acc));
                    regs.acc = add;
                    break;
                }
                case AbcOp.SUB2: {
                    let val = regs.getReg(inst.regs[0]);
                    let sub = mirBlock.push(new MirBin(MirBinOp.Sub, val, regs.acc));
                    regs.acc = sub;
                    break;
                }
                case AbcOp.MUL2: {
                    let val = regs.getReg(inst.regs[0]);
                    let mul = mirBlock.push(new MirBin(MirBinOp.Mul, val, regs.acc));
                    regs.acc = mul;
                    break;
                }
                case AbcOp.DIV2: {
                    let val = regs.getReg(inst.regs[0]);
                    let div = mirBlock.push(new MirBin(MirBinOp.Div, val, regs.acc));
                    regs.acc = div;
                    break;
                }
                case AbcOp.MOD2: {
                    let val = regs.getReg(inst.regs[0]);
                    let mod = mirBlock.push(new MirBin(MirBinOp.Mod, val, regs.acc));
                    regs.acc = mod;
                    break;
                }
                case AbcOp.EQ: {
                    let val = regs.getReg(inst.regs[0]);
                    let eq = mirBlock.push(new MirBin(MirBinOp.Eq, val, regs.acc));
                    regs.acc = eq;
                    break;
                }
                case AbcOp.STRICTEQ: {
                    let val = regs.getReg(inst.regs[0]);
                    let seq = mirBlock.push(new MirBin(MirBinOp.StrictEq, val, regs.acc));
                    regs.acc = seq;
                    break;
                }
                case AbcOp.NOTEQ: {
                    let val = regs.getReg(inst.regs[0]);
                    let neq = mirBlock.push(new MirBin(MirBinOp.NotEq, val, regs.acc));
                    regs.acc = neq;
                    break;
                }
                case AbcOp.STRICTNOTEQ: {
                    let val = regs.getReg(inst.regs[0]);
                    let sneq = mirBlock.push(new MirBin(MirBinOp.StrictNotEq, val, regs.acc));
                    regs.acc = sneq;
                    break;
                }
                case AbcOp.LESS: {
                    let val = regs.getReg(inst.regs[0]);
                    let less = mirBlock.push(new MirBin(MirBinOp.Less, val, regs.acc));
                    regs.acc = less;
                    break;
                }
                case AbcOp.LESSEQ: {
                    let val = regs.getReg(inst.regs[0]);
                    let leq = mirBlock.push(new MirBin(MirBinOp.LessEq, val, regs.acc));
                    regs.acc = leq;
                    break;
                }
                case AbcOp.GREATER: {
                    let val = regs.getReg(inst.regs[0]);
                    let gt = mirBlock.push(new MirBin(MirBinOp.Greater, val, regs.acc));
                    regs.acc = gt;
                    break;
                }
                case AbcOp.GREATEREQ: {
                    let val = regs.getReg(inst.regs[0]);
                    let geq = mirBlock.push(new MirBin(MirBinOp.GreaterEq, val, regs.acc));
                    regs.acc = geq;
                    break;
                }
                case AbcOp.SHL2: {
                    let val = regs.getReg(inst.regs[0]);
                    let shl = mirBlock.push(new MirBin(MirBinOp.Shl, val, regs.acc));
                    regs.acc = shl;
                    break;
                }
                case AbcOp.SHR2: {
                    let val = regs.getReg(inst.regs[0]);
                    let shr = mirBlock.push(new MirBin(MirBinOp.Shr, val, regs.acc));
                    regs.acc = shr;
                    break;
                }
                case AbcOp.ASHR2: {
                    let val = regs.getReg(inst.regs[0]);
                    let ashr = mirBlock.push(new MirBin(MirBinOp.Ashr, val, regs.acc));
                    regs.acc = ashr;
                    break;
                }
                case AbcOp.AND2: {
                    let val = regs.getReg(inst.regs[0]);
                    let and = mirBlock.push(new MirBin(MirBinOp.And, val, regs.acc));
                    regs.acc = and;
                    break;
                }
                case AbcOp.OR2: {
                    let val = regs.getReg(inst.regs[0]);
                    let or = mirBlock.push(new MirBin(MirBinOp.Or, val, regs.acc));
                    regs.acc = or;
                    break;
                }
                case AbcOp.XOR2: {
                    let val = regs.getReg(inst.regs[0]);
                    let xor = mirBlock.push(new MirBin(MirBinOp.Xor, val, regs.acc));
                    regs.acc = xor;
                    break;
                }
                case AbcOp.EXP: {
                    let val = regs.getReg(inst.regs[0]);
                    let exp = mirBlock.push(new MirBin(MirBinOp.Exp, val, regs.acc));
                    regs.acc = exp;
                    break;
                }
                case AbcOp.INC: {
                    let acc = regs.acc;
                    let inc = mirBlock.push(new MirBin(MirBinOp.Add, acc, new MirNum(1)));
                    regs.acc = inc;
                    break;
                }
                case AbcOp.DEC: {
                    let acc = regs.acc;
                    let mir = mirBlock.push(new MirBin(MirBinOp.Sub, acc, new MirNum(1)));
                    regs.acc = mir;
                    break;
                }
                case AbcOp.ISIN: {
                    let acc = regs.acc;
                    let val = regs.getReg(inst.regs[0]);
                    regs.acc = mirBlock.push(new MirBin(MirBinOp.IsIn, val, acc));
                    break;
                }
                case AbcOp.TESTIN: {
                    let level = inst.imms[1];
                    let slot = inst.imms[2];
                    let env = this.lexStack().getTop(level)
                    let val = env.getSlot(slot);
                    regs.acc = mirBlock.push(new MirBin(MirBinOp.IsIn, val, regs.acc));
                    break;
                }
                case AbcOp.INSTANCEOF: {
                    let acc = regs.acc;
                    let val = regs.getReg(inst.regs[0]);
                    regs.acc = mirBlock.push(new MirBin(MirBinOp.InstanceOf, val, acc));
                    break;
                }
                // ----------------bin end----------------
                // ----------------uni begin----------------
                case AbcOp.NEG: {
                    let acc = regs.acc;
                    regs.acc = mirBlock.push(new MirUni(MirUniOp.Neg, acc));
                    break;
                }
                case AbcOp.NOT: {
                    let acc = regs.acc;
                    regs.acc = mirBlock.push(new MirUni(MirUniOp.Not, acc));
                    break;
                }
                case AbcOp.TYPEOF: {
                    let acc = regs.acc;
                    regs.acc = mirBlock.push(new MirUni(MirUniOp.TypeOf, acc));
                    break;
                }
                case AbcOp.ISFALSE: {
                    let acc = regs.acc;
                    regs.acc = mirBlock.push(new MirInstinct(MirInstinctOp.IsFalse, [acc]));
                    break;
                }
                case AbcOp.ISTRUE: {
                    let acc = regs.acc;
                    regs.acc = mirBlock.push(new MirInstinct(MirInstinctOp.IsTrue, [acc]));
                    break;
                }
                // ----------------uni end----------------
                // ----------------iter begin----------------
                case AbcOp.GETNEXTPROPNAME: {
                    regs.acc = mirBlock.push(new MirInstinct(MirInstinctOp.ForInNext, [regs.acc]));
                    break;
                }
                case AbcOp.GETPROPITERATOR: {
                    regs.acc = mirBlock.push(new MirInstinct(MirInstinctOp.ForInIter, [regs.acc]));
                    break;
                }
                case AbcOp.GETITERATOR: {
                    regs.acc = mirBlock.push(new MirInstinct(MirInstinctOp.ForOfIter, [regs.acc]));
                    break;
                }
                case AbcOp.CLOSEITERATOR: {
                    let arg = regs.getReg(inst.regs[0]);
                    regs.acc = mirBlock.push(new MirInstinct(MirInstinctOp.ForOfClose, [arg]));
                    break;
                }
                // ----------------iter end----------------
                // ----------------module namespace begin----------------
                case AbcOp.GETMODULENAMESPACE:
                case AbcOp.WIDE_GETMODULENAMESPACE: {
                    let index = new MirNum(inst.imms[0]);
                    regs.acc = mirBlock.push(new MirInstinct(MirInstinctOp.GetModuleNamespace, [index]));
                    break;
                }
                case AbcOp.GETASYNCITERATOR: {
                    regs.acc = mirBlock.push(new MirInstinct(MirInstinctOp.GetAsyncIter, [regs.acc]));
                    break;
                }
                // ----------------module namespace end----------------
                // ----------------generator begin----------------
                case AbcOp.RESUMEGENERATOR: {
                    regs.acc = mirBlock.push(new MirInstinct(MirInstinctOp.GeneratorResume, [regs.acc]));
                    break;
                }
                case AbcOp.GETRESUMEMODE: {
                    regs.acc = mirBlock.push(new MirInstinct(MirInstinctOp.GetResumeMode, [regs.acc]));
                    break;
                }
                case AbcOp.SUSPENDGENERATOR: {
                    regs.acc = mirBlock.push(new MirInstinct(MirInstinctOp.GeneratorSuspend, [regs.acc]));
                    break;
                }
                // ----------------generator end----------------
                // ----------------special instinct begin----------------
                case AbcOp.GETTEMPLATEOBJECT: {
                    regs.acc = mirBlock.push(new MirInstinct(MirInstinctOp.GetTemplateObject, [regs.acc]));
                    break;
                }
                case AbcOp.DYNAMICIMPORT: {
                    regs.acc = mirBlock.push(new MirInstinct(MirInstinctOp.ImportCall, [regs.acc]));
                    break;
                }
                // ----------------special insinct end----------------
                // ----------------call runtime begin----------------
                case AbcOp.CALLRUNTIME_NOTIFYCONCURRENTRESULT: {
                    mirBlock.push(new MirInstinct(MirInstinctOp.NotifyConcurrentResult, [regs.acc]));
                    break;
                }
                case AbcOp.CALLRUNTIME_DEFINEFIELDBYVALUE: {
                    let obj = regs.getReg(inst.regs[1]);
                    let key = regs.getReg(inst.regs[0]);
                    let val = regs.acc;
                    mirBlock.push(new MirSet(obj, key, val));
                    break;
                }
                case AbcOp.CALLRUNTIME_DEFINEFIELDBYINDEX: {
                    let obj = regs.getReg(inst.regs[0]);
                    let key = new MirNum(inst.imms[1]);
                    let val = regs.acc;
                    mirBlock.push(new MirSet(obj, key, val));
                    break;
                }
                case AbcOp.CALLRUNTIME_TOPROPERTYKEY: {
                    regs.acc = mirBlock.push(new MirInstinct(MirInstinctOp.ToPropertyKey, [regs.acc]));
                    break;
                }
                case AbcOp.CALLRUNTIME_CREATEPRIVATEPROPERTY: {
                    let cnt = inst.imms[0];
                    // todo: add lit array
                    mirBlock.push(new MirInstinct(MirInstinctOp.CreatePrivateProperty, [new MirNum(cnt)]))
                    break;
                }
                case AbcOp.CALLRUNTIME_DEFINEPRIVATEPROPERTY: {
                    let level = inst.imms[1];
                    let slot = inst.imms[2];
                    let obj = regs.getReg(inst.regs[0]);
                    let env = this.lexStack().getTop(level)
                    let val = env.getSlot(slot);
                    mirBlock.push(new MirCopy(val, regs.acc));
                    mirBlock.push(new MirInstinct(MirInstinctOp.DefinePrivateProperty, [obj, val]));
                    break;
                }
                case AbcOp.CALLRUNTIME_CALLINIT: {
                    let this_ = regs.getReg(inst.regs[0]);
                    regs.acc = mirBlock.push(new MirCallThis(regs.acc, this_, []));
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
                    let acc = regs.acc;
                    regs.acc = mirBlock.push(new MirInstinct(MirInstinctOp.IsFalse, [acc]));
                    break;
                }
                case AbcOp.CALLRUNTIME_ISTRUE: {
                    let acc = regs.acc;
                    regs.acc = mirBlock.push(new MirInstinct(MirInstinctOp.IsTrue, [acc]));
                    break;
                }
                case AbcOp.CALLRUNTIME_LDLAZYMODULEVAR:
                case AbcOp.CALLRUNTIME_WIDELDLAZYMODULEVAR:
                case AbcOp.CALLRUNTIME_LDLAZYSENDABLEMODULEVAR:
                case AbcOp.CALLRUNTIME_WIDELDLAZYSENDABLEMODULEVAR: {
                    let index = inst.imms[0];
                    regs.acc = this.funcBuilder.moduleBuilder().getOrInitImportVar(index);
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
                    let toLabel: MirLabel = this.funcBuilder.labels().getOrInit(to);
                    mirBlock.push(new MirGoto(toLabel));
                    DebugAsserts.assert(instIndex == abcBlock.insts.length - 1, "jump/branch must be last inst");
                    break;
                }
                case AbcOp.JEQ: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBuilder.abcFunc().blockOf(target);
                    DebugAsserts.assert(blockIndex + 1 < this.funcBuilder.abcFunc().blocks.length, "jeq must have false block");
                    let falseBlock = this.funcBuilder.abcFunc().blocks[blockIndex + 1];
                    let acc = regs.acc;
                    let val = regs.getReg(inst.regs[0]);
                    let cond = mirBlock.push(new MirBin(MirBinOp.Eq, acc, val));
                    let trueLabel = this.funcBuilder.labels().getOrInit(trueBlock);
                    let falseLabel = this.funcBuilder.labels().getOrInit(falseBlock);
                    mirBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex == abcBlock.insts.length - 1, "jump/branch must be last inst");
                    break;
                }
                case AbcOp.JNE: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBuilder.abcFunc().blockOf(target);
                    DebugAsserts.assert(blockIndex + 1 < this.funcBuilder.abcFunc().blocks.length, "jne must have false block");
                    let falseBlock = this.funcBuilder.abcFunc().blocks[blockIndex + 1];
                    let acc = regs.acc;
                    let val = regs.getReg(inst.regs[0]);
                    let cond = mirBlock.push(new MirBin(MirBinOp.NotEq, acc, val));
                    let trueLabel = this.funcBuilder.labels().getOrInit(trueBlock);
                    let falseLabel = this.funcBuilder.labels().getOrInit(falseBlock);
                    mirBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex == abcBlock.insts.length - 1, "jump/branch must be last inst");
                    break;
                }
                case AbcOp.JSTRICTEQ: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBuilder.abcFunc().blockOf(target);
                    DebugAsserts.assert(blockIndex + 1 < this.funcBuilder.abcFunc().blocks.length, "jstricteq must have false block");
                    let falseBlock = this.funcBuilder.abcFunc().blocks[blockIndex + 1];
                    let acc = regs.acc;
                    let val = regs.getReg(inst.regs[0]);
                    let cond = mirBlock.push(new MirBin(MirBinOp.StrictEq, acc, val));
                    let trueLabel = this.funcBuilder.labels().getOrInit(trueBlock);
                    let falseLabel = this.funcBuilder.labels().getOrInit(falseBlock);
                    mirBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex == abcBlock.insts.length - 1, "jump/branch must be last inst");
                    break;
                }
                case AbcOp.JNSTRICTEQ: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBuilder.abcFunc().blockOf(target);
                    DebugAsserts.assert(blockIndex + 1 < this.funcBuilder.abcFunc().blocks.length, "jstricteq must have false block");
                    let falseBlock = this.funcBuilder.abcFunc().blocks[blockIndex + 1];
                    let acc = regs.acc;
                    let val = regs.getReg(inst.regs[0]);
                    let cond = mirBlock.push(new MirBin(MirBinOp.StrictNotEq, acc, val));
                    let trueLabel = this.funcBuilder.labels().getOrInit(trueBlock);
                    let falseLabel = this.funcBuilder.labels().getOrInit(falseBlock);
                    mirBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex == abcBlock.insts.length - 1, "jump/branch must be last inst");
                    break;
                }
                case AbcOp.JNEZ: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBuilder.abcFunc().blockOf(target);
                    DebugAsserts.assert(blockIndex + 1 < this.funcBuilder.abcFunc().blocks.length, "jnez must have false block");
                    let falseBlock = this.funcBuilder.abcFunc().blocks[blockIndex + 1];
                    let acc = regs.acc;
                    let cond = mirBlock.push(new MirBin(MirBinOp.NotEq, acc, new MirNum(0)));
                    let trueLabel = this.funcBuilder.labels().getOrInit(trueBlock);
                    let falseLabel = this.funcBuilder.labels().getOrInit(falseBlock);
                    mirBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex == abcBlock.insts.length - 1, "jump/branch must be last inst");
                    break;
                }
                case AbcOp.JEQZ: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBuilder.abcFunc().blockOf(target);
                    DebugAsserts.assert(blockIndex + 1 < this.funcBuilder.abcFunc().blocks.length, "jeqz must have false block");
                    let falseBlock = this.funcBuilder.abcFunc().blocks[blockIndex + 1];
                    let acc = regs.acc;
                    let cond = mirBlock.push(new MirBin(MirBinOp.Eq, acc, new MirNum(0)));
                    let trueLabel = this.funcBuilder.labels().getOrInit(trueBlock);
                    let falseLabel = this.funcBuilder.labels().getOrInit(falseBlock);
                    mirBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex == abcBlock.insts.length - 1, "jump/branch must be last inst");
                    break;
                }
                case AbcOp.JSTRICTEQZ: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBuilder.abcFunc().blockOf(target);
                    DebugAsserts.assert(blockIndex + 1 < this.funcBuilder.abcFunc().blocks.length, "jstricteqz must have false block");
                    let falseBlock = this.funcBuilder.abcFunc().blocks[blockIndex + 1];
                    let acc = regs.acc;
                    let cond = mirBlock.push(new MirBin(MirBinOp.StrictEq, acc, new MirNum(0)));
                    let trueLabel = this.funcBuilder.labels().getOrInit(trueBlock);
                    let falseLabel = this.funcBuilder.labels().getOrInit(falseBlock);
                    mirBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex == abcBlock.insts.length - 1, "jump/branch must be last inst");
                    break;
                }
                case AbcOp.JNSTRICTEQZ: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBuilder.abcFunc().blockOf(target);
                    DebugAsserts.assert(blockIndex + 1 < this.funcBuilder.abcFunc().blocks.length, "jnstricteqz must have false block");
                    let falseBlock = this.funcBuilder.abcFunc().blocks[blockIndex + 1];
                    let acc = regs.acc;
                    let cond = mirBlock.push(new MirBin(MirBinOp.StrictNotEq, acc, new MirNum(0)));
                    let trueLabel = this.funcBuilder.labels().getOrInit(trueBlock);
                    let falseLabel = this.funcBuilder.labels().getOrInit(falseBlock);
                    mirBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex == abcBlock.insts.length - 1, "jump/branch must be last inst");
                    break;
                }
                case AbcOp.JEQNULL: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBuilder.abcFunc().blockOf(target);
                    DebugAsserts.assert(blockIndex + 1 < this.funcBuilder.abcFunc().blocks.length, "jeqnull must have false block");
                    let falseBlock = this.funcBuilder.abcFunc().blocks[blockIndex + 1];
                    let acc = regs.acc;
                    let cond = mirBlock.push(new MirBin(MirBinOp.Eq, acc, MirMeta.NULL));
                    let trueLabel = this.funcBuilder.labels().getOrInit(trueBlock);
                    let falseLabel = this.funcBuilder.labels().getOrInit(falseBlock);
                    mirBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex == abcBlock.insts.length - 1, "jump/branch must be last inst");
                    break;
                }
                case AbcOp.JNENULL: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBuilder.abcFunc().blockOf(target);
                    DebugAsserts.assert(blockIndex + 1 < this.funcBuilder.abcFunc().blocks.length, "jnenull must have false block");
                    let falseBlock = this.funcBuilder.abcFunc().blocks[blockIndex + 1];
                    let acc = regs.acc;
                    let cond = mirBlock.push(new MirBin(MirBinOp.NotEq, acc, MirMeta.NULL));
                    let trueLabel = this.funcBuilder.labels().getOrInit(trueBlock);
                    let falseLabel = this.funcBuilder.labels().getOrInit(falseBlock);
                    mirBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex == abcBlock.insts.length - 1, "jump/branch must be last inst");
                    break;
                }
                case AbcOp.JSTRICTEQNULL: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBuilder.abcFunc().blockOf(target);
                    DebugAsserts.assert(blockIndex + 1 < this.funcBuilder.abcFunc().blocks.length, "jstricteqnull must have false block");
                    let falseBlock = this.funcBuilder.abcFunc().blocks[blockIndex + 1];
                    let acc = regs.acc;
                    let cond = mirBlock.push(new MirBin(MirBinOp.StrictEq, acc, MirMeta.NULL));
                    let trueLabel = this.funcBuilder.labels().getOrInit(trueBlock);
                    let falseLabel = this.funcBuilder.labels().getOrInit(falseBlock);
                    mirBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex == abcBlock.insts.length - 1, "jump/branch must be last inst");
                    break;
                }
                case AbcOp.JNSTRICTEQNULL: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBuilder.abcFunc().blockOf(target);
                    DebugAsserts.assert(blockIndex + 1 < this.funcBuilder.abcFunc().blocks.length, "jnstricteqnull must have false block");
                    let falseBlock = this.funcBuilder.abcFunc().blocks[blockIndex + 1];
                    let acc = regs.acc;
                    let cond = mirBlock.push(new MirBin(MirBinOp.StrictNotEq, acc, MirMeta.NULL));
                    let trueLabel = this.funcBuilder.labels().getOrInit(trueBlock);
                    let falseLabel = this.funcBuilder.labels().getOrInit(falseBlock);
                    mirBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex == abcBlock.insts.length - 1, "jump/branch must be last inst");
                    break;
                }
                case AbcOp.JEQUNDEFINED: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBuilder.abcFunc().blockOf(target);
                    DebugAsserts.assert(blockIndex + 1 < this.funcBuilder.abcFunc().blocks.length, "jequndefined must have false block");
                    let falseBlock = this.funcBuilder.abcFunc().blocks[blockIndex + 1];
                    let acc = regs.acc;
                    let cond = mirBlock.push(new MirBin(MirBinOp.Eq, acc, MirMeta.UNDEFINED));
                    let trueLabel = this.funcBuilder.labels().getOrInit(trueBlock);
                    let falseLabel = this.funcBuilder.labels().getOrInit(falseBlock);
                    mirBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex == abcBlock.insts.length - 1, "jump/branch must be last inst");
                    break;
                }
                case AbcOp.JNEUNDEFINED: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBuilder.abcFunc().blockOf(target);
                    DebugAsserts.assert(blockIndex + 1 < this.funcBuilder.abcFunc().blocks.length, "jneundefined must have false block");
                    let falseBlock = this.funcBuilder.abcFunc().blocks[blockIndex + 1];
                    let acc = regs.acc;
                    let cond = mirBlock.push(new MirBin(MirBinOp.NotEq, acc, MirMeta.UNDEFINED));
                    let trueLabel = this.funcBuilder.labels().getOrInit(trueBlock);
                    let falseLabel = this.funcBuilder.labels().getOrInit(falseBlock);
                    mirBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex == abcBlock.insts.length - 1, "jump/branch must be last inst");
                    break;
                }
                case AbcOp.JSTRICTEQUNDEFINED: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBuilder.abcFunc().blockOf(target);
                    DebugAsserts.assert(blockIndex + 1 < this.funcBuilder.abcFunc().blocks.length, "jstrictequndefined must have false block");
                    let falseBlock = this.funcBuilder.abcFunc().blocks[blockIndex + 1];
                    let acc = regs.acc;
                    let cond = mirBlock.push(new MirBin(MirBinOp.StrictEq, acc, MirMeta.UNDEFINED));
                    let trueLabel = this.funcBuilder.labels().getOrInit(trueBlock);
                    let falseLabel = this.funcBuilder.labels().getOrInit(falseBlock);
                    mirBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex == abcBlock.insts.length - 1, "jump/branch must be last inst");
                    break;
                }
                case AbcOp.JNSTRICTEQUNDEFINED: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBuilder.abcFunc().blockOf(target);
                    DebugAsserts.assert(blockIndex + 1 < this.funcBuilder.abcFunc().blocks.length, "jnstrictequndefined must have false block");
                    let falseBlock = this.funcBuilder.abcFunc().blocks[blockIndex + 1];
                    let acc = regs.acc;
                    let cond = mirBlock.push(new MirBin(MirBinOp.StrictNotEq, acc, MirMeta.UNDEFINED));
                    let trueLabel = this.funcBuilder.labels().getOrInit(trueBlock);
                    let falseLabel = this.funcBuilder.labels().getOrInit(falseBlock);
                    mirBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex == abcBlock.insts.length - 1, "jump/branch must be last inst");
                    break;
                }
                // ----------------jump end----------------
                // ----------------define func begin----------------
                case AbcOp.DEFINEMETHOD: {
                    let methodId = inst.getMethod(0);
                    let method = this.funcBuilder.defFuncBySign(methodId, currentIndex);
                    let mirFunc = mirBlock.push(new MirDefFunc(method, 0));
                    // todo: set mirfunc.HomeObject
                    // arkBlock.push(new MirSet(mirFunc, new MirStr("HomeObject"), regs.acc));
                    regs.acc = mirFunc;
                    this.funcBuilder.addSubFunc(mirFunc as MirDefFunc);
                    break;
                }
                case AbcOp.DEFINEFUNC: {
                    let methodId = inst.ids[0];
                    let func = this.funcBuilder.defFuncBySign(methodId, currentIndex);
                    let mirFunc = mirBlock.push(new MirDefFunc(func, 0));
                    regs.acc = mirFunc;
                    this.funcBuilder.addSubFunc(mirFunc as MirDefFunc);
                    break;
                }
                case AbcOp.DEFINEGETTERSETTERBYVALUE: {
                    let obj = regs.getReg(inst.regs[0]);
                    let key = regs.getReg(inst.regs[1]);
                    let getter = regs.getReg(inst.regs[2]);
                    let setter = regs.getReg(inst.regs[3]);
                    let mirAccessor = mirBlock.push(new MirAccessor(obj, key, getter, setter));
                    regs.acc = mirAccessor;
                    break;
                }
                // ----------------define func end----------------
                // ----------------define class begin----------------
                case AbcOp.DEFINECLASSWITHBUFFER: {
                    let clsBuilder = new ClassBuilder(this.funcBuilder, inst.imms[1], currentIndex);
                    let mirClass: MirClass = clsBuilder.parseLits(inst.getMethod(0), inst.getLitArray(1));
                    let parentClass: MirDefClass = regs.getReg(inst.regs[0]) as MirDefClass;
                    let mirDefClass: MirDefClass = new MirDefClass(mirClass, parentClass.mirClass);
                    regs.acc = mirDefClass;
                    this.funcBuilder.classDefines().add(mirDefClass);
                    mirBlock.push(mirDefClass);
                    break;
                }
                // ----------------define class end----------------
                // ----------------call begin----------------
                case AbcOp.CALLTHIS0: {
                    let target = regs.acc;
                    let this_ = regs.getReg(inst.regs[0]);
                    regs.acc = mirBlock.push(new MirCallThis(target, this_, []));;
                    break;
                }
                case AbcOp.CALLTHIS1: {
                    let target = regs.acc;
                    let this_ = regs.getReg(inst.regs[0]);
                    let arg = regs.getReg(inst.regs[1]);
                    regs.acc = mirBlock.push(new MirCallThis(target, this_, [arg]));
                    break;
                }
                case AbcOp.CALLTHIS2: {
                    let target = regs.acc;
                    let this_ = regs.getReg(inst.regs[0]);
                    let args = [regs.getReg(inst.regs[1]), regs.getReg(inst.regs[2])];
                    regs.acc = mirBlock.push(new MirCallThis(target, this_, args));
                    break;
                }
                case AbcOp.CALLTHIS3: {
                    let target = regs.acc;
                    let this_ = regs.getReg(inst.regs[0]);
                    let args = [regs.getReg(inst.regs[1]), regs.getReg(inst.regs[2]), regs.getReg(inst.regs[3])];
                    regs.acc = mirBlock.push(new MirCallThis(target, this_, args));;
                    break;
                }
                case AbcOp.APPLY: {
                    let target = regs.acc;
                    let this_ = regs.getReg(inst.regs[0]);
                    let args = regs.getReg(inst.regs[1]);
                    regs.acc = mirBlock.push(new MirApply(target, this_, args));
                    break;
                }
                case AbcOp.CALLTHISRANGE: {
                    let target = regs.acc;
                    let this_ = inst.regs[0];
                    let argNum = inst.imms[1];
                    let args: MirStmt[] = [];
                    for (let i = 1; i <= argNum; i++) {
                        args.push(regs.getReg(this_ + i));
                    }
                    regs.acc = mirBlock.push(new MirCallThis(target, regs.getReg(this_), args));
                    break;
                }
                case AbcOp.WIDE_CALLTHISRANGE: {
                    let target = regs.acc;
                    let this_ = inst.regs[0];
                    let argNum = inst.imms[0];
                    let args: MirStmt[] = [];
                    for (let i = 1; i <= argNum; i++) {
                        args.push(regs.getReg(this_ + i));
                    }
                    regs.acc = mirBlock.push(new MirCallThis(target, regs.getReg(this_), args));
                    break;
                }
                case AbcOp.CALLARG0: {
                    let target = regs.acc;
                    regs.acc = mirBlock.push(new MirCall(target, []));
                    break;
                }
                case AbcOp.CALLARG1: {
                    let target = regs.acc;
                    let arg = regs.getReg(inst.regs[0]);
                    regs.acc = mirBlock.push(new MirCall(target, [arg]));
                    break;
                }
                case AbcOp.CALLARGS2: {
                    let target = regs.acc;
                    let args = [regs.getReg(inst.regs[0]), regs.getReg(inst.regs[1])];
                    regs.acc = mirBlock.push(new MirCall(target, args));
                    break;
                }
                case AbcOp.CALLARGS3: {
                    let target = regs.acc;
                    let args = [regs.getReg(inst.regs[0]), regs.getReg(inst.regs[1]), regs.getReg(inst.regs[2])];
                    regs.acc = mirBlock.push(new MirCall(target, args));
                    break;
                }
                case AbcOp.CALLRANGE: {
                    let target = regs.acc;
                    let argStart = inst.regs[0];
                    let argNum = inst.imms[1];
                    let args: MirStmt[] = [];
                    for (let i = 0; i < argNum; i++) {
                        let arg = regs.getReg(argStart + i);
                        args.push(arg);
                    }
                    regs.acc = mirBlock.push(new MirCall(target, args));
                    break;
                }
                case AbcOp.WIDE_CALLRANGE: {
                    let target = regs.acc;
                    let argStart = inst.regs[0];
                    let argNum = inst.imms[0];
                    let args: MirStmt[] = [];
                    for (let i = 0; i < argNum; i++) {
                        let arg = regs.getReg(argStart + i);
                        args.push(arg);
                    }
                    regs.acc = mirBlock.push(new MirCall(target, args));
                    break;
                }
                case AbcOp.SUPERCALLTHISRANGE: {
                    let argStart = inst.regs[0];
                    let argNum = inst.imms[1];
                    let args: MirStmt[] = [];
                    for (let i = 0; i < argNum; i++) {
                        args.push(regs.getReg(argStart + i));
                    }
                    regs.acc = mirBlock.push(new MirInstinct(MirInstinctOp.SuperCallThis, args));
                    break;
                }
                case AbcOp.WIDE_SUPERCALLTHISRANGE: {
                    let argStart = inst.regs[0];
                    let argNum = inst.imms[0];
                    let args: MirStmt[] = [];
                    for (let i = 0; i < argNum; i++) {
                        args.push(regs.getReg(argStart + i));
                    }
                    regs.acc = mirBlock.push(new MirInstinct(MirInstinctOp.SuperCallThis, args));
                    break;
                }
                case AbcOp.SUPERCALLSPREAD: {
                    let args = regs.getReg(inst.regs[0]);
                    regs.acc = mirBlock.push(new MirInstinct(MirInstinctOp.SuperCall, [regs.acc, args]));
                    break;
                }
                case AbcOp.SUPERCALLARROWRANGE: {
                    let argStart = inst.regs[0];
                    let argNum = inst.imms[1];
                    let args: MirStmt[] = [];
                    for (let i = 0; i < argNum; i++) {
                        args.push(regs.getReg(argStart + i));
                    }
                    regs.acc = mirBlock.push(new MirInstinct(MirInstinctOp.SuperCall, [regs.acc, ...args]));
                    break;
                }
                case AbcOp.WIDE_SUPERCALLARROWRANGE: {
                    let argStart = inst.regs[0];
                    let argNum = inst.imms[0];
                    let args: MirStmt[] = [];
                    for (let i = 0; i < argNum; i++) {
                        args.push(regs.getReg(argStart + i));
                    }
                    regs.acc = mirBlock.push(new MirInstinct(MirInstinctOp.SuperCall, [regs.acc, ...args]));
                    break;
                }
                // ----------------call end----------------
                // ----------------async begin----------------
                case AbcOp.ASYNCFUNCTIONRESOLVE: {
                    let asyncFunc = regs.getReg(inst.regs[0]);
                    let value = regs.acc;
                    regs.acc = mirBlock.push(new MirInstinct(MirInstinctOp.AsyncFunctionResolve, [asyncFunc, value]));
                    break;
                }
                case AbcOp.ASYNCFUNCTIONREJECT: {
                    let asyncFunc = regs.getReg(inst.regs[0]);
                    let value = regs.acc;
                    regs.acc = mirBlock.push(new MirInstinct(MirInstinctOp.AsyncFunctionReject, [asyncFunc, value]));
                    break;
                }
                case AbcOp.ASYNCGENERATORREJECT: {
                    let generator = regs.getReg(inst.regs[0]);
                    let error = regs.acc;
                    regs.acc = mirBlock.push(new MirInstinct(MirInstinctOp.AsyncGeneratorReject, [generator, error]));
                    break;
                }
                case AbcOp.ASYNCFUNCTIONENTER: {
                    regs.acc = mirBlock.push(new MirInstinct(MirInstinctOp.AsyncFunctionEnter, []));
                    break;
                }
                case AbcOp.ASYNCGENERATORRESOLVE: {
                    let generator = regs.getReg(inst.regs[0]);
                    let value = regs.getReg(inst.regs[1]);
                    let done = regs.getReg(inst.regs[2]);
                    regs.acc = mirBlock.push(new MirInstinct(MirInstinctOp.AsyncGeneratorResolve, [generator, value, done]));
                    break;
                }
                case AbcOp.ASYNCFUNCTIONAWAITUNCAUGHT: {
                    let func = regs.getReg(inst.regs[0]);
                    regs.acc = mirBlock.push(new MirInstinct(MirInstinctOp.AwaitExpression, [func, regs.acc]));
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
                    let value = regs.acc;
                    mirBlock.push(new MirThrow(value));
                    break;
                }
                case AbcOp.THROW_NOTEXISTS: {
                    mirBlock.push(new MirThrow(MirError.NOT_EXIST));
                    break;
                }
                case AbcOp.THROW_PATTERNNONCOERCIBLE: {
                    mirBlock.push(new MirThrow(MirError.PATTERN_NON_COERCIBLE));
                    break;
                }
                case AbcOp.THROW_DELETESUPERPROPERTY: {
                    mirBlock.push(new MirThrow(MirError.DELETE_SUPER_PROPERTY));
                    break;
                }
                case AbcOp.THROW_CONSTASSIGNMENT: {
                    mirBlock.push(new MirThrow(MirError.CONST_ASSIGNMENT));
                    break;
                }
                // ----------------throw end----------------
                // ----------------return begin----------------
                case AbcOp.RETURNUNDEFINED: {
                    mirBlock.push(new MirRet(MirMeta.UNDEFINED));
                    break;
                }
                case AbcOp.RETURN: {
                    mirBlock.push(new MirRet(regs.acc));
                    break;
                }
                // ----------------return end----------------
                default: {
                    Asserts.todo(`unimplement ${inst}`);
                }
            }
        }
        return new BuildBlock(regs, mirBlock);
    }
}