import { AbcOp } from '../../model/abc/AbcOp';
import { MirBinOp, MirContextSymbol, MirInstinctOp, MirUniOp } from '../../model/mir/MirOp';
import { MirBlock } from '../../model/mir/MirBlock';
import {
    MirAccessor,
    MirApply,
    MirArray,
    MirBigInt,
    MirBin,
    MirCall,
    MirCallThis,
    MirCatch,
    MirCond,
    MirCopy,
    MirDefClass,
    MirDefFunc,
    MirError,
    MirGet,
    MirGetSuper,
    MirGoto,
    MirInstinct,
    MirLabel,
    MirMeta,
    MirNew,
    MirNum,
    MirObject,
    MirReg,
    MirRegex,
    MirRet,
    MirSet,
    MirSetSuper,
    MirStmt,
    MirStr,
    MirThrow,
    MirUni,
} from '../../model/mir/Mir';
import { DebugAsserts } from '../../utils/DebugAsserts';
import { LexEnv, LexStack } from './LexStack';
import { Asserts } from '../../utils/Asserts';
import { AbcBlock } from '../../model/abc/AbcBlock';
import { MirClass } from '../../model/mir/MirClass';
import { FuncBuilder } from './FuncBuilder';
import { ClassBuilder } from './ClassBuilder';
import { AbcLitType } from '../../model/abc/AbcInst';
import Logger, { LOG_MODULE_TYPE } from '../../../utils/logger';
import { MirFunc } from '../../model/mir/MirFunc';
import { HAPLER_UPGRADE_NOTATION } from '../../common/Const';

const logger = Logger.getLogger(LOG_MODULE_TYPE.HAPLER, 'Abc2Mir');

// acc reg number
const ACC_NUM = 1;
// ark vm regs:
// acc regs para
/**
 * Register state for tracking variable definitions and uses during MIR construction.
 *
 * This class manages the state of virtual machine registers during translation
 * from ABC bytecode to MIR. It tracks:
 * - Definitions (defs): Statements that produce values stored in registers
 * - Uses (uses): Statements that consume values from registers
 *
 * Register layout:
 * - Index 0: Accumulator (ACC) register
 * - Index 1 to regNum: Local registers (v0, v1, ...)
 * - Index regNum+1 to regNum+paraNum: Parameter registers (a0, a1, ...)
 *
 * This is used by dataflow analysis passes like ReachDef to determine which
 * definitions reach each use point in the program.
 */
export class RegState {
    /** The MIR block this register state belongs to */
    block: MirBlock;
    /** Predecessor blocks in the control flow graph (for dataflow analysis) */
    prevs: RegState[] = [];
    /** Non-local defined registers (reads from outside this block) */
    uses: MirStmt[];
    /** Local defined registers (definitions produced in this block) */
    defs: MirStmt[];
    /** Number of local registers (excluding parameters) */
    regNum: number;
    /** Number of parameter registers */
    paraNum: number;

    /**
     * Creates a new register state.
     * @param reg Number of local registers
     * @param para Number of parameter registers
     * @param block The MIR block this state belongs to
     */
    constructor(reg: number, para: number, block: MirBlock) {
        this.uses = new Array(ACC_NUM + reg + para);
        this.defs = new Array(ACC_NUM + reg + para);
        this.regNum = reg;
        this.paraNum = para;
        this.block = block;
    }

    /**
     * Gets or creates the accumulator register statement.
     * The accumulator is at index 0 and holds the result of most operations.
     * @returns The statement representing the accumulator value.
     */
    get acc(): MirStmt {
        return this.getOrInit(0);
    }

    /**
     * Sets the accumulator register value.
     * @param value The statement that produces the accumulator value.
     */
    set acc(value: MirStmt) {
        this.defs[0] = value;
    }

    /**
     * Sets a parameter register value.
     * @param index The parameter index (0 for a0, 1 for a1, etc.)
     * @param value The statement that produces the parameter value.
     */
    setArg(index: number, value: MirStmt) {
        this.defs[ACC_NUM + this.regNum + index] = value;
    }

    /**
     * Sets a local register value.
     * @param index The local register index (0 for v0, 1 for v1, etc.)
     * @param value The statement that produces the register value.
     */
    setReg(index: number, value: MirStmt) {
        this.defs[ACC_NUM + index] = value;
    }

    /**
     * Gets a parameter register value.
     * @param index The parameter index (0 for a0, 1 for a1, etc.)
     * @returns The statement representing the parameter value.
     */
    getArg(index: number): MirStmt {
        return this.getOrInit(ACC_NUM + this.regNum + index);
    }

    /**
     * Gets a local register value.
     * @param index The local register index (0 for v0, 1 for v1, etc.)
     * @returns The statement representing the register value.
     */
    getReg(index: number): MirStmt {
        return this.getOrInit(ACC_NUM + index);
    }

    /**
     * Gets or initializes a register at the specified index.
     * If no definition exists, creates a new MirReg and adds it to the block.
     * @param index The register index.
     * @returns The statement at the given index.
     */
    private getOrInit(index: number): MirStmt {
        if (!this.defs[index]) {
            if (!this.uses[index]) {
                let reg = new MirReg(index);
                this.block.push(reg);
                this.uses[index] = reg;
            }
            return this.uses[index];
        }
        return this.defs[index];
    }

    /**
     * Gets the total number of registers.
     * @returns ACC + local registers + parameter registers.
     */
    public getLength(): number {
        return ACC_NUM + this.regNum + this.paraNum;
    }
}

// building time block state
/**
 * Block state for tracking register information during MIR construction.
 *
 * This class pairs a MirBlock with its corresponding RegState, maintaining
 * the relationship between control flow blocks and their register states.
 * It is used during the translation from ABC bytecode to MIR and subsequent
 * dataflow analysis passes.
 */
export class BlockState {
    /** The register state for this block */
    public regs: RegState;
    /** The MIR control flow block */
    public block: MirBlock;

    /**
     * Creates a new block state.
     * @param regs The register state for this block
     * @param block The MIR control flow block
     */
    constructor(regs: RegState, block: MirBlock) {
        this.regs = regs;
        this.block = block;
    }
}

// pandair to mir translator
export class Abc2Mir {
    private funcBuilder: FuncBuilder;
    private defEnv: LexEnv;
    private blockIndex: number;
    private abcBlock: AbcBlock;
    private mirBlock: MirBlock;
    private regState: RegState;

    constructor(funcBuilder: FuncBuilder, defIndex: LexEnv, blockIndex: number, abcBlock: AbcBlock) {
        this.funcBuilder = funcBuilder;
        this.defEnv = defIndex;
        this.blockIndex = blockIndex;
        this.abcBlock = abcBlock;
        this.mirBlock = new MirBlock(abcBlock.label);
        this.regState = new RegState(funcBuilder.regNum(), funcBuilder.paraNum(), this.mirBlock);
    }

    lexStack(): LexStack {
        return this.funcBuilder.lexStack();
    }

    setArg(value: MirStmt[]) {
        for (let i = 0; i < value.length; i++) {
            this.regState.setArg(i, value[i]);
        }
    }

    catchException(errName: string) {
        const err = new MirCatch(errName);
        this.mirBlock.push(err);
        this.regState.acc = err;
    }

    abc2Mir(): BlockState {
        // currentIndex表示的是当前词法环境的层级，最小为0，且每一层级可能有多个词法环境
        for (let [instIndex, inst] of this.abcBlock.insts.entries()) {
            switch (inst.op) {
                // ----------------lexenv begin----------------
                case AbcOp.NEWLEXENV:
                case AbcOp.NEWLEXENVWITHNAME:
                case AbcOp.WIDE_NEWLEXENV:
                case AbcOp.WIDE_NEWLEXENVWITHNAME: {
                    // num of slots in lexenv
                    let num = inst.imms[0];
                    this.lexStack().pushEnv(this.funcBuilder.mirFunc(), num);
                    this.regState.acc = MirMeta.LEXENV;
                    break;
                }
                case AbcOp.POPLEXENV: {
                    this.lexStack().popEnv();
                    break;
                }
                // ----------------lexenv end----------------
                // ----------------new begin----------------
                case AbcOp.NEWOBJRANGE: {
                    let paraNum = inst.imms[1];
                    let classObj = this.regState.getReg(inst.regs[0]);
                    let args = [];
                    for (let i = 1; i < paraNum; i++) {
                        args.push(this.regState.getReg(inst.regs[0] + i));
                    }
                    this.regState.acc = this.mirBlock.push(new MirNew(classObj, args));
                    break;
                }
                case AbcOp.WIDE_NEWOBJRANGE: {
                    let paraNum = inst.imms[0];
                    let classObj = this.regState.getReg(inst.regs[0]);
                    let args = [];
                    for (let i = 1; i < paraNum; i++) {
                        args.push(this.regState.getReg(inst.regs[0] + i));
                    }
                    this.regState.acc = this.mirBlock.push(new MirNew(classObj, args));
                    break;
                }
                case AbcOp.NEWOBJAPPLY: {
                    let classObj = this.regState.getReg(inst.regs[0]);
                    let args = [this.regState.acc];
                    this.regState.acc = this.mirBlock.push(new MirNew(classObj, args));
                    break;
                }
                // ----------------new end----------------
                // ----------------create begin----------------
                case AbcOp.CREATEEMPTYOBJECT: {
                    this.regState.acc = this.mirBlock.push(new MirObject([]));
                    break;
                }
                case AbcOp.CREATEEMPTYARRAY: {
                    this.regState.acc = this.mirBlock.push(new MirArray([]));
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
                    this.regState.acc = this.mirBlock.push(new MirArray(items));
                    break;
                }
                case AbcOp.CREATEOBJECTWITHBUFFER: {
                    let clsBuilder = new ClassBuilder(this.funcBuilder, inst.imms[1], this.lexStack().top()!);
                    let buffer = inst.getLitArray(0);
                    let mirObj: MirObject = clsBuilder.parseObject(this.mirBlock, this.lexStack().top()!, buffer);
                    this.regState.acc = this.mirBlock.push(mirObj);
                    break;
                }
                case AbcOp.CREATEREGEXPWITHLITERAL: {
                    let regexStr = inst.getStr(0);
                    let modifier = inst.imms[1];
                    this.regState.acc = this.mirBlock.push(new MirRegex(regexStr, modifier));
                    break;
                }
                case AbcOp.CREATEOBJECTWITHEXCLUDEDKEYS:
                case AbcOp.WIDE_CREATEOBJECTWITHEXCLUDEDKEYS: {
                    let range = inst.imms[0];
                    let obj = this.regState.getReg(inst.regs[0]);
                    let begin = inst.regs[1];
                    let excludes = [];
                    for (let i = 0; i <= range; i++) {
                        excludes.push(this.regState.getReg(begin + i));
                    }
                    this.regState.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.CreateObjectWithExcludedKeys, [obj, ...excludes]));
                    break;
                }
                case AbcOp.CREATEGENERATOROBJ: {
                    let funcObj = this.regState.getReg(inst.regs[0]);
                    this.regState.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.CreateGeneratorObj, [funcObj]));
                    break;
                }
                case AbcOp.CREATEASYNCGENERATOROBJ: {
                    let funcObj = this.regState.getReg(inst.regs[0]);
                    this.regState.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.CreateAsyncGeneratorObj, [funcObj]));
                    break;
                }
                // ----------------create end----------------
                // ----------------object operation begin----------------
                case AbcOp.DELOBJPROP: {
                    let obj = this.regState.getReg(inst.regs[0]);
                    this.mirBlock.push(new MirBin(MirBinOp.Delete, obj, this.regState.acc));
                    break;
                }
                case AbcOp.COPYDATAPROPERTIES: {
                    let from = this.regState.acc;
                    let to = this.regState.getReg(inst.regs[0]);
                    this.regState.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.CopyDataProperties, [to, from]));
                    break;
                }
                case AbcOp.DEFINEPROPERTYBYNAME:
                case AbcOp.DEFINEFIELDBYNAME: {
                    let obj = this.regState.getReg(inst.regs[0]);
                    let key = new MirStr(inst.getStr(0));
                    let val = this.regState.acc;
                    this.mirBlock.push(new MirSet(obj, key, val));
                    break;
                }
                // ----------------object operation end----------------
                // ----------------copy begin----------------
                case AbcOp.MOV: {
                    let to = inst.regs[0];
                    let from = inst.regs[1];
                    let freg = this.regState.getReg(from);
                    this.regState.setReg(to, freg);
                    break;
                }
                case AbcOp.COPYRESTARGS:
                case AbcOp.WIDE_COPYRESTARGS: {
                    let start = inst.imms[0];
                    DebugAsserts.assert(start === this.funcBuilder.abcFunc().paraNum - 4, 'copyrestargs: restargs start is not equal with args length');
                    let restArgs = this.funcBuilder.getOrInitCtx(MirContextSymbol.RestArgs);
                    this.regState.acc = restArgs;
                    // If restArgs is used, the last argument is restArgs
                    let args = this.funcBuilder.args();
                    DebugAsserts.assert(args.length > 0, 'args.length > 0');
                    args[args.length - 1] = restArgs;
                    break;
                }
                // ----------------copy end----------------
                // ----------------ld begin----------------
                case AbcOp.LDA: {
                    let reg = inst.regs[0];
                    let val = this.regState.getReg(reg);
                    this.regState.acc = val;
                    break;
                }
                case AbcOp.LDAI:
                case AbcOp.FLDAI: {
                    let val = inst.imms[0];
                    this.regState.acc = new MirNum(val);
                    break;
                }
                case AbcOp.LDUNDEFINED: {
                    this.regState.acc = MirMeta.UNDEFINED;
                    break;
                }
                case AbcOp.LDNULL: {
                    this.regState.acc = MirMeta.NULL;
                    break;
                }
                case AbcOp.LDHOLE: {
                    this.regState.acc = MirMeta.HOLE;
                    break;
                }
                case AbcOp.LDTRUE: {
                    this.regState.acc = MirMeta.TRUE;
                    break;
                }
                case AbcOp.LDFALSE: {
                    this.regState.acc = MirMeta.FALSE;
                    break;
                }
                case AbcOp.LDNAN: {
                    this.regState.acc = MirMeta.NAN;
                    break;
                }
                case AbcOp.LDINFINITY: {
                    this.regState.acc = MirMeta.INFINITY;
                    break;
                }
                case AbcOp.LDGLOBAL: {
                    this.regState.acc = MirMeta.GLOBAL;
                    break;
                }
                case AbcOp.LDSYMBOL: {
                    this.regState.acc = MirMeta.SYMBOL;
                    break;
                }
                case AbcOp.LDNEWTARGET: {
                    this.regState.acc = this.funcBuilder.getOrInitCtx(MirContextSymbol.NewTarget);
                    break;
                }
                case AbcOp.LDTHIS: {
                    this.regState.acc = this.funcBuilder.getOrInitCtx(MirContextSymbol.This);
                    break;
                }
                case AbcOp.LDFUNCTION: {
                    this.regState.acc = this.funcBuilder.getOrInitCtx(MirContextSymbol.FunctionObject);
                    break;
                }
                case AbcOp.GETUNMAPPEDARGS: {
                    this.regState.acc = this.funcBuilder.getOrInitCtx(MirContextSymbol.Arguments);
                    break;
                }
                case AbcOp.LDA_STR: {
                    let str = inst.getStr(0);
                    this.regState.acc = new MirStr(str);
                    break;
                }
                case AbcOp.LDOBJBYNAME: {
                    let obj = this.regState.acc;
                    let key = new MirStr(inst.getStr(0));
                    let getObj = this.mirBlock.push(new MirGet(obj, key));
                    this.regState.acc = getObj;
                    break;
                }
                case AbcOp.LDOBJBYVALUE: {
                    let obj = this.regState.getReg(inst.regs[0]);
                    let key = this.regState.acc;
                    let getObj = this.mirBlock.push(new MirGet(obj, key));
                    this.regState.acc = getObj;
                    break;
                }
                case AbcOp.LDOBJBYINDEX: {
                    let obj = this.regState.acc;
                    let key = new MirNum(inst.imms[1]);
                    let getObj = this.mirBlock.push(new MirGet(obj, key));
                    this.regState.acc = getObj;
                    break;
                }
                case AbcOp.WIDE_LDOBJBYINDEX: {
                    let obj = this.regState.acc;
                    let key = new MirNum(inst.imms[0]);
                    let getObj = this.mirBlock.push(new MirGet(obj, key));
                    this.regState.acc = getObj;
                    break;
                }
                case AbcOp.LDTHISBYNAME: {
                    let key = new MirStr(inst.getStr(0));
                    let this_ = this.funcBuilder.getOrInitCtx(MirContextSymbol.This);
                    let getObj = this.mirBlock.push(new MirGet(this_, key));
                    this.regState.acc = getObj;
                    break;
                }
                case AbcOp.LDTHISBYVALUE: {
                    let this_ = this.funcBuilder.getOrInitCtx(MirContextSymbol.This);
                    this.regState.acc = this.mirBlock.push(new MirGet(this_, this.regState.acc));
                    break;
                }
                case AbcOp.LDSUPERBYNAME: {
                    let super_ = this.funcBuilder.getOrInitCtx(MirContextSymbol.Super);
                    let key = new MirStr(inst.getStr(0));
                    this.regState.acc = this.mirBlock.push(new MirGetSuper(super_, key, this.regState.acc));
                    break;
                }
                case AbcOp.LDSUPERBYVALUE: {
                    let super_ = this.funcBuilder.getOrInitCtx(MirContextSymbol.Super);
                    let accessorThis = this.regState.getReg(inst.regs[0]);
                    this.regState.acc = this.mirBlock.push(new MirGetSuper(super_, this.regState.acc, accessorThis));
                    break;
                }
                case AbcOp.LDLEXVAR:
                case AbcOp.WIDE_LDLEXVAR: {
                    let level = inst.imms[0];
                    let slot = inst.imms[1];
                    let env = this.lexStack().getTop(level);
                    let val = env.getSlot(slot);
                    this.regState.acc = val;
                    break;
                }
                case AbcOp.LDGLOBALVAR: {
                    let key = inst.getStr(0);
                    let global_ = MirMeta.GLOBAL;
                    let getObj = this.mirBlock.push(new MirGet(global_, new MirStr(key)));
                    this.regState.acc = getObj;
                    break;
                }
                case AbcOp.TRYLDGLOBALBYNAME: {
                    let key = inst.getStr(0);
                    let global_ = MirMeta.GLOBAL;
                    let getObj = this.mirBlock.push(new MirGet(global_, new MirStr(key)));
                    this.regState.acc = getObj;
                    // todo: may throw error
                    break;
                }
                case AbcOp.LDEXTERNALMODULEVAR:
                case AbcOp.WIDE_LDEXTERNALMODULEVAR: {
                    let index = inst.imms[0];
                    this.regState.acc = this.funcBuilder.moduleBuilder().getOrInitImportVar(index);
                    break;
                }
                case AbcOp.LDLOCALMODULEVAR:
                case AbcOp.WIDE_LDLOCALMODULEVAR: {
                    let index = inst.imms[0];
                    this.regState.acc = this.funcBuilder.moduleBuilder().getOrInitExportVar(index);
                    break;
                }
                case AbcOp.LDBIGINT: {
                    let val = inst.getStr(0);
                    this.regState.acc = new MirBigInt(BigInt(val));
                    break;
                }
                case AbcOp.LDPRIVATEPROPERTY: {
                    let level = inst.imms[1];
                    let slot = inst.imms[2];
                    let env = this.lexStack().getTop(level);
                    let val = env.getSlot(slot);
                    this.regState.acc = this.mirBlock.push(new MirGet(this.regState.acc, val));
                    break;
                }
                // ----------------ld end----------------
                // ----------------st begin----------------
                case AbcOp.STA: {
                    let reg = inst.regs[0];
                    let val = this.regState.acc;
                    this.regState.setReg(reg, val);
                    break;
                }
                case AbcOp.STLEXVAR:
                case AbcOp.WIDE_STLEXVAR: {
                    let acc = this.regState.acc;
                    let level = inst.imms[0];
                    let slot = inst.imms[1];
                    let env = this.lexStack().getTop(level);
                    let val = env.getSlot(slot);
                    this.mirBlock.push(new MirCopy(val, acc));
                    break;
                }
                case AbcOp.STGLOBALVAR: {
                    let key = new MirStr(inst.getStr(0));
                    this.mirBlock.push(new MirSet(MirMeta.GLOBAL, key, this.regState.acc));
                    break;
                }
                case AbcOp.STMODULEVAR:
                case AbcOp.WIDE_STMODULEVAR: {
                    let index = inst.imms[0];
                    this.mirBlock.push(new MirCopy(this.funcBuilder.moduleBuilder().getOrInitExportVar(index), this.regState.acc));
                    break;
                }
                case AbcOp.STOWNBYNAME: {
                    let obj = this.regState.getReg(inst.regs[0]);
                    let key = new MirStr(inst.getStr(0));
                    this.mirBlock.push(new MirSet(obj, key, this.regState.acc));
                    break;
                }
                case AbcOp.STOWNBYVALUE: {
                    let obj = this.regState.getReg(inst.regs[0]);
                    let key = this.regState.getReg(inst.regs[1]);
                    this.mirBlock.push(new MirSet(obj, key, this.regState.acc));
                    break;
                }
                case AbcOp.STOWNBYINDEX: {
                    let obj = this.regState.getReg(inst.regs[0]);
                    let key = new MirNum(inst.imms[1]);
                    this.mirBlock.push(new MirSet(obj, key, this.regState.acc));
                    break;
                }
                case AbcOp.WIDE_STOWNBYINDEX: {
                    let obj = this.regState.getReg(inst.regs[0]);
                    let key = new MirNum(inst.imms[0]);
                    this.mirBlock.push(new MirSet(obj, key, this.regState.acc));
                    break;
                }
                case AbcOp.STOWNBYNAMEWITHNAMESET: {
                    let obj = this.regState.getReg(inst.regs[0]);
                    let key = inst.getStr(0);
                    this.mirBlock.push(new MirSet(obj, new MirStr(key), this.regState.acc));
                    this.mirBlock.push(new MirInstinct(MirInstinctOp.SetFuncName, [this.regState.acc, new MirStr(key)]));
                    break;
                }
                case AbcOp.STOWNBYVALUEWITHNAMESET: {
                    let obj = this.regState.getReg(inst.regs[0]);
                    let key = this.regState.getReg(inst.regs[1]);
                    this.mirBlock.push(new MirSet(obj, key, this.regState.acc));
                    this.mirBlock.push(new MirInstinct(MirInstinctOp.SetFuncName, [this.regState.acc, key]));
                    break;
                }
                case AbcOp.STOBJBYNAME: {
                    let obj = this.regState.getReg(inst.regs[0]);
                    let key = new MirStr(inst.getStr(0));
                    this.mirBlock.push(new MirSet(obj, key, this.regState.acc));
                    break;
                }
                case AbcOp.STOBJBYVALUE: {
                    let obj = this.regState.getReg(inst.regs[0]);
                    let key = this.regState.getReg(inst.regs[1]);
                    this.mirBlock.push(new MirSet(obj, key, this.regState.acc));
                    break;
                }
                case AbcOp.STOBJBYINDEX: {
                    let obj = this.regState.getReg(inst.regs[0]);
                    let key = new MirNum(inst.imms[1]);
                    this.mirBlock.push(new MirSet(obj, key, this.regState.acc));
                    break;
                }
                case AbcOp.WIDE_STOBJBYINDEX: {
                    let obj = this.regState.getReg(inst.regs[0]);
                    let key = new MirNum(inst.imms[0]);
                    this.mirBlock.push(new MirSet(obj, key, this.regState.acc));
                    break;
                }
                case AbcOp.STTHISBYNAME: {
                    let this_ = this.funcBuilder.getOrInitCtx(MirContextSymbol.This);
                    let key = new MirStr(inst.getStr(0));
                    this.mirBlock.push(new MirSet(this_, key, this.regState.acc));
                    break;
                }
                case AbcOp.STTHISBYVALUE: {
                    let this_ = this.funcBuilder.getOrInitCtx(MirContextSymbol.This);
                    let key = this.regState.getReg(inst.regs[0]);
                    this.mirBlock.push(new MirSet(this_, key, this.regState.acc));
                    break;
                }
                case AbcOp.STSUPERBYVALUE: {
                    let super_ = this.funcBuilder.getOrInitCtx(MirContextSymbol.Super);
                    let accessorThis = this.regState.getReg(inst.regs[0]);
                    let key = this.regState.getReg(inst.regs[1]);
                    this.mirBlock.push(new MirSetSuper(super_, key, this.regState.acc, accessorThis));
                    break;
                }
                case AbcOp.STSUPERBYNAME: {
                    let super_ = this.funcBuilder.getOrInitCtx(MirContextSymbol.Super);
                    let key = new MirStr(inst.getStr(0));
                    let accessorThis = this.regState.getReg(inst.regs[0]);
                    this.mirBlock.push(new MirSetSuper(super_, key, this.regState.acc, accessorThis));
                    break;
                }
                case AbcOp.STCONSTTOGLOBALRECORD:
                case AbcOp.STTOGLOBALRECORD: {
                    let key = inst.getStr(0);
                    let global_ = MirMeta.GLOBAL;
                    this.mirBlock.push(new MirSet(global_, new MirStr(key), this.regState.acc));
                    break;
                }
                case AbcOp.TRYSTGLOBALBYNAME: {
                    let key = inst.getStr(0);
                    let global_ = MirMeta.GLOBAL;
                    this.mirBlock.push(new MirSet(global_, new MirStr(key), this.regState.acc));
                    // todo: may throw error
                    break;
                }
                case AbcOp.STARRAYSPREAD: {
                    let array = this.regState.getReg(inst.regs[0]);
                    let index = this.regState.getReg(inst.regs[1]);
                    this.regState.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.StArraySpread, [array, index, this.regState.acc]));
                    break;
                }
                case AbcOp.STPRIVATEPROPERTY: {
                    let level = inst.imms[1];
                    let slot = inst.imms[2];
                    let obj = this.regState.getReg(inst.regs[0]);
                    let env = this.lexStack().getTop(level);
                    let key = env.getSlot(slot);
                    this.mirBlock.push(new MirSet(obj, key, this.regState.acc));
                    break;
                }
                case AbcOp.SETOBJECTWITHPROTO: {
                    let val = this.regState.getReg(inst.regs[0]);
                    this.mirBlock.push(new MirSet(this.regState.acc, new MirStr('__proto__'), val));
                    break;
                }
                case AbcOp.SETGENERATORSTATE: {
                    let generator = this.regState.acc;
                    let state = inst.imms[0];
                    this.mirBlock.push(new MirInstinct(MirInstinctOp.SetGeneratorState, [generator, new MirNum(state)]));
                    break;
                }
                // ----------------st end----------------
                // ----------------bin begin----------------
                case AbcOp.ADD2: {
                    let val = this.regState.getReg(inst.regs[0]);
                    let add = this.mirBlock.push(new MirBin(MirBinOp.Add, val, this.regState.acc));
                    this.regState.acc = add;
                    break;
                }
                case AbcOp.SUB2: {
                    let val = this.regState.getReg(inst.regs[0]);
                    let sub = this.mirBlock.push(new MirBin(MirBinOp.Sub, val, this.regState.acc));
                    this.regState.acc = sub;
                    break;
                }
                case AbcOp.MUL2: {
                    let val = this.regState.getReg(inst.regs[0]);
                    let mul = this.mirBlock.push(new MirBin(MirBinOp.Mul, val, this.regState.acc));
                    this.regState.acc = mul;
                    break;
                }
                case AbcOp.DIV2: {
                    let val = this.regState.getReg(inst.regs[0]);
                    let div = this.mirBlock.push(new MirBin(MirBinOp.Div, val, this.regState.acc));
                    this.regState.acc = div;
                    break;
                }
                case AbcOp.MOD2: {
                    let val = this.regState.getReg(inst.regs[0]);
                    let mod = this.mirBlock.push(new MirBin(MirBinOp.Mod, val, this.regState.acc));
                    this.regState.acc = mod;
                    break;
                }
                case AbcOp.EQ: {
                    let val = this.regState.getReg(inst.regs[0]);
                    let eq = this.mirBlock.push(new MirBin(MirBinOp.Eq, val, this.regState.acc));
                    this.regState.acc = eq;
                    break;
                }
                case AbcOp.STRICTEQ: {
                    let val = this.regState.getReg(inst.regs[0]);
                    let seq = this.mirBlock.push(new MirBin(MirBinOp.StrictEq, val, this.regState.acc));
                    this.regState.acc = seq;
                    break;
                }
                case AbcOp.NOTEQ: {
                    let val = this.regState.getReg(inst.regs[0]);
                    let neq = this.mirBlock.push(new MirBin(MirBinOp.NotEq, val, this.regState.acc));
                    this.regState.acc = neq;
                    break;
                }
                case AbcOp.STRICTNOTEQ: {
                    let val = this.regState.getReg(inst.regs[0]);
                    let sneq = this.mirBlock.push(new MirBin(MirBinOp.StrictNotEq, val, this.regState.acc));
                    this.regState.acc = sneq;
                    break;
                }
                case AbcOp.LESS: {
                    let val = this.regState.getReg(inst.regs[0]);
                    let less = this.mirBlock.push(new MirBin(MirBinOp.Less, val, this.regState.acc));
                    this.regState.acc = less;
                    break;
                }
                case AbcOp.LESSEQ: {
                    let val = this.regState.getReg(inst.regs[0]);
                    let leq = this.mirBlock.push(new MirBin(MirBinOp.LessEq, val, this.regState.acc));
                    this.regState.acc = leq;
                    break;
                }
                case AbcOp.GREATER: {
                    let val = this.regState.getReg(inst.regs[0]);
                    let gt = this.mirBlock.push(new MirBin(MirBinOp.Greater, val, this.regState.acc));
                    this.regState.acc = gt;
                    break;
                }
                case AbcOp.GREATEREQ: {
                    let val = this.regState.getReg(inst.regs[0]);
                    let geq = this.mirBlock.push(new MirBin(MirBinOp.GreaterEq, val, this.regState.acc));
                    this.regState.acc = geq;
                    break;
                }
                case AbcOp.SHL2: {
                    let val = this.regState.getReg(inst.regs[0]);
                    let shl = this.mirBlock.push(new MirBin(MirBinOp.Shl, val, this.regState.acc));
                    this.regState.acc = shl;
                    break;
                }
                case AbcOp.SHR2: {
                    let val = this.regState.getReg(inst.regs[0]);
                    let shr = this.mirBlock.push(new MirBin(MirBinOp.Shr, val, this.regState.acc));
                    this.regState.acc = shr;
                    break;
                }
                case AbcOp.ASHR2: {
                    let val = this.regState.getReg(inst.regs[0]);
                    let ashr = this.mirBlock.push(new MirBin(MirBinOp.Ashr, val, this.regState.acc));
                    this.regState.acc = ashr;
                    break;
                }
                case AbcOp.AND2: {
                    let val = this.regState.getReg(inst.regs[0]);
                    let and = this.mirBlock.push(new MirBin(MirBinOp.And, val, this.regState.acc));
                    this.regState.acc = and;
                    break;
                }
                case AbcOp.OR2: {
                    let val = this.regState.getReg(inst.regs[0]);
                    let or = this.mirBlock.push(new MirBin(MirBinOp.Or, val, this.regState.acc));
                    this.regState.acc = or;
                    break;
                }
                case AbcOp.XOR2: {
                    let val = this.regState.getReg(inst.regs[0]);
                    let xor = this.mirBlock.push(new MirBin(MirBinOp.Xor, val, this.regState.acc));
                    this.regState.acc = xor;
                    break;
                }
                case AbcOp.EXP: {
                    let val = this.regState.getReg(inst.regs[0]);
                    let exp = this.mirBlock.push(new MirBin(MirBinOp.Exp, val, this.regState.acc));
                    this.regState.acc = exp;
                    break;
                }
                case AbcOp.INC: {
                    let acc = this.regState.acc;
                    let inc = this.mirBlock.push(new MirBin(MirBinOp.Add, acc, new MirNum(1)));
                    this.regState.acc = inc;
                    break;
                }
                case AbcOp.DEC: {
                    let acc = this.regState.acc;
                    let mir = this.mirBlock.push(new MirBin(MirBinOp.Sub, acc, new MirNum(1)));
                    this.regState.acc = mir;
                    break;
                }
                case AbcOp.ISIN: {
                    let acc = this.regState.acc;
                    let val = this.regState.getReg(inst.regs[0]);
                    this.regState.acc = this.mirBlock.push(new MirBin(MirBinOp.IsIn, val, acc));
                    break;
                }
                case AbcOp.TESTIN: {
                    let level = inst.imms[1];
                    let slot = inst.imms[2];
                    let env = this.lexStack().getTop(level);
                    let val = env.getSlot(slot);
                    this.regState.acc = this.mirBlock.push(new MirBin(MirBinOp.IsIn, val, this.regState.acc));
                    break;
                }
                case AbcOp.INSTANCEOF: {
                    let acc = this.regState.acc;
                    let val = this.regState.getReg(inst.regs[0]);
                    this.regState.acc = this.mirBlock.push(new MirBin(MirBinOp.InstanceOf, val, acc));
                    break;
                }
                // ----------------bin end----------------
                // ----------------uni begin----------------
                case AbcOp.NEG: {
                    let acc = this.regState.acc;
                    this.regState.acc = this.mirBlock.push(new MirUni(MirUniOp.Neg, acc));
                    break;
                }
                case AbcOp.NOT: {
                    let acc = this.regState.acc;
                    this.regState.acc = this.mirBlock.push(new MirUni(MirUniOp.Not, acc));
                    break;
                }
                case AbcOp.TYPEOF: {
                    let acc = this.regState.acc;
                    this.regState.acc = this.mirBlock.push(new MirUni(MirUniOp.TypeOf, acc));
                    break;
                }
                case AbcOp.ISFALSE: {
                    let acc = this.regState.acc;
                    this.regState.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.IsFalse, [acc]));
                    break;
                }
                case AbcOp.ISTRUE: {
                    let acc = this.regState.acc;
                    this.regState.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.IsTrue, [acc]));
                    break;
                }
                // ----------------uni end----------------
                // ----------------iter begin----------------
                case AbcOp.GETNEXTPROPNAME: {
                    let iter = this.regState.getReg(inst.regs[0]);
                    this.regState.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.ForInNext, [iter]));
                    break;
                }
                case AbcOp.GETPROPITERATOR: {
                    this.regState.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.ForInIter, [this.regState.acc]));
                    break;
                }
                case AbcOp.GETITERATOR: {
                    this.regState.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.ForOfIter, [this.regState.acc]));
                    break;
                }
                case AbcOp.CLOSEITERATOR: {
                    let arg = this.regState.getReg(inst.regs[0]);
                    this.regState.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.ForOfClose, [arg]));
                    break;
                }
                case AbcOp.GETASYNCITERATOR: {
                    this.regState.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.AsyncForOfIter, [this.regState.acc]));
                    break;
                }
                case AbcOp.CREATEITERRESULTOBJ: {
                    let val = this.regState.getReg(inst.regs[0]);
                    let done = this.regState.getReg(inst.regs[1]);
                    this.regState.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.CreateIterResultObject, [val, done]));
                    break;
                }
                // ----------------iter end----------------
                // ----------------module namespace begin----------------
                case AbcOp.GETMODULENAMESPACE:
                case AbcOp.WIDE_GETMODULENAMESPACE: {
                    let index = new MirNum(inst.imms[0]);
                    this.regState.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.GetModuleNamespace, [index]));
                    break;
                }
                // ----------------module namespace end----------------
                // ----------------generator begin----------------
                case AbcOp.RESUMEGENERATOR: {
                    this.regState.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.GeneratorResume, [this.regState.acc]));
                    break;
                }
                case AbcOp.GETRESUMEMODE: {
                    this.regState.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.GetResumeMode, [this.regState.acc]));
                    break;
                }
                case AbcOp.SUSPENDGENERATOR: {
                    let generator = this.regState.getReg(inst.regs[0]);
                    this.regState.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.GeneratorSuspend, [generator, this.regState.acc]));
                    break;
                }
                // ----------------generator end----------------
                // ----------------special instinct begin----------------
                case AbcOp.GETTEMPLATEOBJECT: {
                    this.regState.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.GetTemplateObject, [this.regState.acc]));
                    break;
                }
                case AbcOp.DYNAMICIMPORT: {
                    this.regState.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.ImportCall, [this.regState.acc]));
                    break;
                }
                // ----------------special insinct end----------------
                // ----------------call runtime begin----------------
                case AbcOp.CALLRUNTIME_NOTIFYCONCURRENTRESULT: {
                    this.mirBlock.push(new MirInstinct(MirInstinctOp.NotifyConcurrentResult, [this.regState.acc]));
                    break;
                }
                case AbcOp.CALLRUNTIME_DEFINEFIELDBYVALUE: {
                    let obj = this.regState.getReg(inst.regs[1]);
                    let key = this.regState.getReg(inst.regs[0]);
                    let val = this.regState.acc;
                    this.mirBlock.push(new MirSet(obj, key, val));
                    break;
                }
                case AbcOp.CALLRUNTIME_DEFINEFIELDBYINDEX: {
                    let obj = this.regState.getReg(inst.regs[0]);
                    let key = new MirNum(inst.imms[1]);
                    let val = this.regState.acc;
                    this.mirBlock.push(new MirSet(obj, key, val));
                    break;
                }
                case AbcOp.CALLRUNTIME_TOPROPERTYKEY: {
                    this.regState.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.ToPropertyKey, [this.regState.acc]));
                    break;
                }
                case AbcOp.CALLRUNTIME_CREATEPRIVATEPROPERTY: {
                    let cnt = inst.imms[0];
                    // todo: add lit array
                    this.mirBlock.push(new MirInstinct(MirInstinctOp.CreatePrivateProperty, [new MirNum(cnt)]));
                    break;
                }
                case AbcOp.CALLRUNTIME_DEFINEPRIVATEPROPERTY: {
                    let level = inst.imms[1];
                    let slot = inst.imms[2];
                    let obj = this.regState.getReg(inst.regs[0]);
                    let env = this.lexStack().getTop(level);
                    let val = env.getSlot(slot);
                    this.mirBlock.push(new MirCopy(val, this.regState.acc));
                    this.mirBlock.push(new MirInstinct(MirInstinctOp.DefinePrivateProperty, [obj, val]));
                    break;
                }
                case AbcOp.CALLRUNTIME_CALLINIT: {
                    let this_ = this.regState.getReg(inst.regs[0]);
                    this.regState.acc = this.mirBlock.push(new MirCallThis(this.regState.acc, this_, []));
                    break;
                }
                case AbcOp.CALLRUNTIME_DEFINESENDABLECLASS: {
                    let clsBuilder = new ClassBuilder(this.funcBuilder, inst.imms[1], this.lexStack().top()!);
                    let mirClass: MirClass = clsBuilder.parseSendable(inst.getMethod(0), inst.getLitArray(1));
                    let parentClass: MirStmt = this.regState.getReg(inst.regs[0]);
                    let mirDefClass: MirDefClass = new MirDefClass(mirClass, parentClass);
                    this.regState.acc = this.mirBlock.push(mirDefClass);
                    this.funcBuilder.classDefines().add(mirDefClass);
                    break;
                }
                case AbcOp.CALLRUNTIME_NEWSENDABLEENV:
                case AbcOp.CALLRUNTIME_WIDENEWSENDABLEENV: {
                    this.funcBuilder.lexStack().addSendable(this.funcBuilder.mirFunc(), inst.imms[0]);
                    break;
                }
                case AbcOp.CALLRUNTIME_LDSENDABLEVAR:
                case AbcOp.CALLRUNTIME_WIDELDSENDABLEVAR: {
                    let env = this.lexStack().getSendableEnv();
                    const slot = inst.imms[0];
                    const val = env.getSlot(slot);
                    this.regState.acc = val;
                    break;
                }
                case AbcOp.CALLRUNTIME_LDSENDABLELOCALMODULEVAR:
                case AbcOp.CALLRUNTIME_WIDELDSENDABLELOCALMODULEVAR: {
                    let index = inst.imms[0];
                    this.regState.acc = this.funcBuilder.moduleBuilder().getOrInitExportVar(index);
                    break;
                }
                case AbcOp.CALLRUNTIME_STSENDABLEVAR:
                case AbcOp.CALLRUNTIME_WIDESTSENDABLEVAR: {
                    let env = this.lexStack().getSendableEnv();
                    const slot = inst.imms[0];
                    const val = env.getSlot(slot);
                    let acc = this.regState.acc;
                    this.mirBlock.push(new MirCopy(val, acc));
                    break;
                }
                case AbcOp.CALLRUNTIME_LDSENDABLECLASS: {
                    const slot = inst.imms[0];
                    let env = this.lexStack().getSendableEnv();
                    const val = env.getSlot(slot);
                    this.regState.acc = val;
                    break;
                }
                case AbcOp.CALLRUNTIME_LDSENDABLEEXTERNALMODULEVAR:
                case AbcOp.CALLRUNTIME_WIDELDSENDABLEEXTERNALMODULEVAR: {
                    let index = inst.imms[0];
                    this.regState.acc = this.funcBuilder.moduleBuilder().getOrInitImportVar(index);
                    break;
                }
                case AbcOp.CALLRUNTIME_ISFALSE: {
                    let acc = this.regState.acc;
                    this.regState.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.IsFalse, [acc]));
                    break;
                }
                case AbcOp.CALLRUNTIME_ISTRUE: {
                    let acc = this.regState.acc;
                    this.regState.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.IsTrue, [acc]));
                    break;
                }
                case AbcOp.CALLRUNTIME_LDLAZYMODULEVAR:
                case AbcOp.CALLRUNTIME_WIDELDLAZYMODULEVAR:
                case AbcOp.CALLRUNTIME_LDLAZYSENDABLEMODULEVAR:
                case AbcOp.CALLRUNTIME_WIDELDLAZYSENDABLEMODULEVAR: {
                    let index = inst.imms[0];
                    this.regState.acc = this.funcBuilder.moduleBuilder().getOrInitImportVar(index);
                    break;
                }
                // ----------------call runtime end----------------
                // ----------------to number begin----------------
                case AbcOp.TONUMBER:
                case AbcOp.TONUMERIC: {
                    Asserts.pass('tonumeric or tonumber');
                    break;
                }
                // ----------------to number end----------------
                // ----------------patch var begin----------------
                case AbcOp.WIDE_LDPATCHVAR: {
                    Asserts.todo('ld patch var');
                    break;
                }
                case AbcOp.WIDE_STPATCHVAR: {
                    Asserts.todo('st patch var');
                    break;
                }
                // ----------------patch var end----------------
                // ----------------jump begin----------------
                case AbcOp.JMP: {
                    let target = inst.ids[0];
                    let to: AbcBlock = this.funcBuilder.abcFunc().blockOf(target);
                    let toLabel: MirLabel = this.funcBuilder.getLabel(to);
                    this.mirBlock.push(new MirGoto(toLabel));
                    DebugAsserts.assert(instIndex === this.abcBlock.insts.length - 1, 'jump/branch must be last inst');
                    break;
                }
                case AbcOp.JEQ: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBuilder.abcFunc().blockOf(target);
                    DebugAsserts.assert(this.blockIndex + 1 < this.funcBuilder.abcFunc().blocks.length, 'jeq must have false block');
                    let falseBlock = this.funcBuilder.abcFunc().blocks[this.blockIndex + 1];
                    let acc = this.regState.acc;
                    let val = this.regState.getReg(inst.regs[0]);
                    let cond = this.mirBlock.push(new MirBin(MirBinOp.Eq, acc, val));
                    let trueLabel = this.funcBuilder.getLabel(trueBlock);
                    let falseLabel = this.funcBuilder.getLabel(falseBlock);
                    this.mirBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex === this.abcBlock.insts.length - 1, 'jump/branch must be last inst');
                    break;
                }
                case AbcOp.JNE: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBuilder.abcFunc().blockOf(target);
                    DebugAsserts.assert(this.blockIndex + 1 < this.funcBuilder.abcFunc().blocks.length, 'jne must have false block');
                    let falseBlock = this.funcBuilder.abcFunc().blocks[this.blockIndex + 1];
                    let acc = this.regState.acc;
                    let val = this.regState.getReg(inst.regs[0]);
                    let cond = this.mirBlock.push(new MirBin(MirBinOp.NotEq, acc, val));
                    let trueLabel = this.funcBuilder.getLabel(trueBlock);
                    let falseLabel = this.funcBuilder.getLabel(falseBlock);
                    this.mirBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex === this.abcBlock.insts.length - 1, 'jump/branch must be last inst');
                    break;
                }
                case AbcOp.JSTRICTEQ: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBuilder.abcFunc().blockOf(target);
                    DebugAsserts.assert(this.blockIndex + 1 < this.funcBuilder.abcFunc().blocks.length, 'jstricteq must have false block');
                    let falseBlock = this.funcBuilder.abcFunc().blocks[this.blockIndex + 1];
                    let acc = this.regState.acc;
                    let val = this.regState.getReg(inst.regs[0]);
                    let cond = this.mirBlock.push(new MirBin(MirBinOp.StrictEq, acc, val));
                    let trueLabel = this.funcBuilder.getLabel(trueBlock);
                    let falseLabel = this.funcBuilder.getLabel(falseBlock);
                    this.mirBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex === this.abcBlock.insts.length - 1, 'jump/branch must be last inst');
                    break;
                }
                case AbcOp.JNSTRICTEQ: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBuilder.abcFunc().blockOf(target);
                    DebugAsserts.assert(this.blockIndex + 1 < this.funcBuilder.abcFunc().blocks.length, 'jstricteq must have false block');
                    let falseBlock = this.funcBuilder.abcFunc().blocks[this.blockIndex + 1];
                    let acc = this.regState.acc;
                    let val = this.regState.getReg(inst.regs[0]);
                    let cond = this.mirBlock.push(new MirBin(MirBinOp.StrictNotEq, acc, val));
                    let trueLabel = this.funcBuilder.getLabel(trueBlock);
                    let falseLabel = this.funcBuilder.getLabel(falseBlock);
                    this.mirBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex === this.abcBlock.insts.length - 1, 'jump/branch must be last inst');
                    break;
                }
                case AbcOp.JNEZ: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBuilder.abcFunc().blockOf(target);
                    DebugAsserts.assert(this.blockIndex + 1 < this.funcBuilder.abcFunc().blocks.length, 'jnez must have false block');
                    let falseBlock = this.funcBuilder.abcFunc().blocks[this.blockIndex + 1];
                    let acc = this.regState.acc;
                    let cond = this.mirBlock.push(new MirBin(MirBinOp.NotEq, acc, new MirNum(0)));
                    let trueLabel = this.funcBuilder.getLabel(trueBlock);
                    let falseLabel = this.funcBuilder.getLabel(falseBlock);
                    this.mirBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex === this.abcBlock.insts.length - 1, 'jump/branch must be last inst');
                    break;
                }
                case AbcOp.JEQZ: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBuilder.abcFunc().blockOf(target);
                    DebugAsserts.assert(this.blockIndex + 1 < this.funcBuilder.abcFunc().blocks.length, 'jeqz must have false block');
                    let falseBlock = this.funcBuilder.abcFunc().blocks[this.blockIndex + 1];
                    let acc = this.regState.acc;
                    let cond = this.mirBlock.push(new MirBin(MirBinOp.Eq, acc, new MirNum(0)));
                    let trueLabel = this.funcBuilder.getLabel(trueBlock);
                    let falseLabel = this.funcBuilder.getLabel(falseBlock);
                    this.mirBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex === this.abcBlock.insts.length - 1, 'jump/branch must be last inst');
                    break;
                }
                case AbcOp.JSTRICTEQZ: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBuilder.abcFunc().blockOf(target);
                    DebugAsserts.assert(this.blockIndex + 1 < this.funcBuilder.abcFunc().blocks.length, 'jstricteqz must have false block');
                    let falseBlock = this.funcBuilder.abcFunc().blocks[this.blockIndex + 1];
                    let acc = this.regState.acc;
                    let cond = this.mirBlock.push(new MirBin(MirBinOp.StrictEq, acc, new MirNum(0)));
                    let trueLabel = this.funcBuilder.getLabel(trueBlock);
                    let falseLabel = this.funcBuilder.getLabel(falseBlock);
                    this.mirBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex === this.abcBlock.insts.length - 1, 'jump/branch must be last inst');
                    break;
                }
                case AbcOp.JNSTRICTEQZ: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBuilder.abcFunc().blockOf(target);
                    DebugAsserts.assert(this.blockIndex + 1 < this.funcBuilder.abcFunc().blocks.length, 'jnstricteqz must have false block');
                    let falseBlock = this.funcBuilder.abcFunc().blocks[this.blockIndex + 1];
                    let acc = this.regState.acc;
                    let cond = this.mirBlock.push(new MirBin(MirBinOp.StrictNotEq, acc, new MirNum(0)));
                    let trueLabel = this.funcBuilder.getLabel(trueBlock);
                    let falseLabel = this.funcBuilder.getLabel(falseBlock);
                    this.mirBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex === this.abcBlock.insts.length - 1, 'jump/branch must be last inst');
                    break;
                }
                case AbcOp.JEQNULL: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBuilder.abcFunc().blockOf(target);
                    DebugAsserts.assert(this.blockIndex + 1 < this.funcBuilder.abcFunc().blocks.length, 'jeqnull must have false block');
                    let falseBlock = this.funcBuilder.abcFunc().blocks[this.blockIndex + 1];
                    let acc = this.regState.acc;
                    let cond = this.mirBlock.push(new MirBin(MirBinOp.Eq, acc, MirMeta.NULL));
                    let trueLabel = this.funcBuilder.getLabel(trueBlock);
                    let falseLabel = this.funcBuilder.getLabel(falseBlock);
                    this.mirBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex === this.abcBlock.insts.length - 1, 'jump/branch must be last inst');
                    break;
                }
                case AbcOp.JNENULL: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBuilder.abcFunc().blockOf(target);
                    DebugAsserts.assert(this.blockIndex + 1 < this.funcBuilder.abcFunc().blocks.length, 'jnenull must have false block');
                    let falseBlock = this.funcBuilder.abcFunc().blocks[this.blockIndex + 1];
                    let acc = this.regState.acc;
                    let cond = this.mirBlock.push(new MirBin(MirBinOp.NotEq, acc, MirMeta.NULL));
                    let trueLabel = this.funcBuilder.getLabel(trueBlock);
                    let falseLabel = this.funcBuilder.getLabel(falseBlock);
                    this.mirBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex === this.abcBlock.insts.length - 1, 'jump/branch must be last inst');
                    break;
                }
                case AbcOp.JSTRICTEQNULL: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBuilder.abcFunc().blockOf(target);
                    DebugAsserts.assert(this.blockIndex + 1 < this.funcBuilder.abcFunc().blocks.length, 'jstricteqnull must have false block');
                    let falseBlock = this.funcBuilder.abcFunc().blocks[this.blockIndex + 1];
                    let acc = this.regState.acc;
                    let cond = this.mirBlock.push(new MirBin(MirBinOp.StrictEq, acc, MirMeta.NULL));
                    let trueLabel = this.funcBuilder.getLabel(trueBlock);
                    let falseLabel = this.funcBuilder.getLabel(falseBlock);
                    this.mirBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex === this.abcBlock.insts.length - 1, 'jump/branch must be last inst');
                    break;
                }
                case AbcOp.JNSTRICTEQNULL: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBuilder.abcFunc().blockOf(target);
                    DebugAsserts.assert(this.blockIndex + 1 < this.funcBuilder.abcFunc().blocks.length, 'jnstricteqnull must have false block');
                    let falseBlock = this.funcBuilder.abcFunc().blocks[this.blockIndex + 1];
                    let acc = this.regState.acc;
                    let cond = this.mirBlock.push(new MirBin(MirBinOp.StrictNotEq, acc, MirMeta.NULL));
                    let trueLabel = this.funcBuilder.getLabel(trueBlock);
                    let falseLabel = this.funcBuilder.getLabel(falseBlock);
                    this.mirBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex === this.abcBlock.insts.length - 1, 'jump/branch must be last inst');
                    break;
                }
                case AbcOp.JEQUNDEFINED: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBuilder.abcFunc().blockOf(target);
                    DebugAsserts.assert(this.blockIndex + 1 < this.funcBuilder.abcFunc().blocks.length, 'jequndefined must have false block');
                    let falseBlock = this.funcBuilder.abcFunc().blocks[this.blockIndex + 1];
                    let acc = this.regState.acc;
                    let cond = this.mirBlock.push(new MirBin(MirBinOp.Eq, acc, MirMeta.UNDEFINED));
                    let trueLabel = this.funcBuilder.getLabel(trueBlock);
                    let falseLabel = this.funcBuilder.getLabel(falseBlock);
                    this.mirBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex === this.abcBlock.insts.length - 1, 'jump/branch must be last inst');
                    break;
                }
                case AbcOp.JNEUNDEFINED: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBuilder.abcFunc().blockOf(target);
                    DebugAsserts.assert(this.blockIndex + 1 < this.funcBuilder.abcFunc().blocks.length, 'jneundefined must have false block');
                    let falseBlock = this.funcBuilder.abcFunc().blocks[this.blockIndex + 1];
                    let acc = this.regState.acc;
                    let cond = this.mirBlock.push(new MirBin(MirBinOp.NotEq, acc, MirMeta.UNDEFINED));
                    let trueLabel = this.funcBuilder.getLabel(trueBlock);
                    let falseLabel = this.funcBuilder.getLabel(falseBlock);
                    this.mirBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex === this.abcBlock.insts.length - 1, 'jump/branch must be last inst');
                    break;
                }
                case AbcOp.JSTRICTEQUNDEFINED: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBuilder.abcFunc().blockOf(target);
                    DebugAsserts.assert(this.blockIndex + 1 < this.funcBuilder.abcFunc().blocks.length, 'jstrictequndefined must have false block');
                    let falseBlock = this.funcBuilder.abcFunc().blocks[this.blockIndex + 1];
                    let acc = this.regState.acc;
                    let cond = this.mirBlock.push(new MirBin(MirBinOp.StrictEq, acc, MirMeta.UNDEFINED));
                    let trueLabel = this.funcBuilder.getLabel(trueBlock);
                    let falseLabel = this.funcBuilder.getLabel(falseBlock);
                    this.mirBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex === this.abcBlock.insts.length - 1, 'jump/branch must be last inst');
                    break;
                }
                case AbcOp.JNSTRICTEQUNDEFINED: {
                    let target = inst.ids[0];
                    let trueBlock = this.funcBuilder.abcFunc().blockOf(target);
                    DebugAsserts.assert(this.blockIndex + 1 < this.funcBuilder.abcFunc().blocks.length, 'jnstrictequndefined must have false block');
                    let falseBlock = this.funcBuilder.abcFunc().blocks[this.blockIndex + 1];
                    let acc = this.regState.acc;
                    let cond = this.mirBlock.push(new MirBin(MirBinOp.StrictNotEq, acc, MirMeta.UNDEFINED));
                    let trueLabel = this.funcBuilder.getLabel(trueBlock);
                    let falseLabel = this.funcBuilder.getLabel(falseBlock);
                    this.mirBlock.push(new MirCond(cond, trueLabel, falseLabel));
                    DebugAsserts.assert(instIndex === this.abcBlock.insts.length - 1, 'jump/branch must be last inst');
                    break;
                }
                // ----------------jump end----------------
                // ----------------define func begin----------------
                case AbcOp.DEFINEMETHOD: {
                    let methodSign: string = inst.getMethod(0);
                    let method: MirFunc = this.funcBuilder.defFuncBySign(methodSign, this.lexStack().top()!);
                    this.funcBuilder.addSubFunc(method);
                    let mirDefFunc: MirDefFunc = this.mirBlock.push(new MirDefFunc(method, 0, this.regState.acc)) as MirDefFunc;
                    // todo: set mirfunc.HomeObject
                    this.regState.acc = mirDefFunc;
                    break;
                }
                case AbcOp.DEFINEFUNC: {
                    let methodSign = inst.getMethod(0);
                    let func: MirFunc = this.funcBuilder.defFuncBySign(methodSign, this.lexStack().top()!);
                    this.funcBuilder.addSubFunc(func);
                    let mirDefFunc: MirDefFunc = this.mirBlock.push(new MirDefFunc(func, 0, MirMeta.UNDEFINED)) as MirDefFunc;
                    this.regState.acc = mirDefFunc;
                    break;
                }
                case AbcOp.DEFINEGETTERSETTERBYVALUE: {
                    let obj = this.regState.getReg(inst.regs[0]);
                    let key = this.regState.getReg(inst.regs[1]);
                    let getter = this.regState.getReg(inst.regs[2]);
                    let setter = this.regState.getReg(inst.regs[3]);
                    let mirAccessor = this.mirBlock.push(new MirAccessor(obj, key, getter, setter));
                    this.regState.acc = mirAccessor;
                    break;
                }
                // ----------------define func end----------------
                // ----------------define class begin----------------
                case AbcOp.DEFINECLASSWITHBUFFER: {
                    let clsBuilder = new ClassBuilder(this.funcBuilder, inst.imms[1], this.lexStack().top()!);
                    let mirClass: MirClass = clsBuilder.parseClass(inst.getMethod(0), inst.getLitArray(1));
                    let parentClass: MirStmt = this.regState.getReg(inst.regs[0]);
                    let mirDefClass: MirDefClass = new MirDefClass(mirClass, parentClass);
                    this.regState.acc = this.mirBlock.push(mirDefClass);
                    this.funcBuilder.classDefines().add(mirDefClass);
                    break;
                }
                // ----------------define class end----------------
                // ----------------call begin----------------
                case AbcOp.CALLTHIS0: {
                    let target = this.regState.acc;
                    let this_ = this.regState.getReg(inst.regs[0]);
                    this.regState.acc = this.mirBlock.push(new MirCallThis(target, this_, []));
                    break;
                }
                case AbcOp.CALLTHIS1: {
                    let target = this.regState.acc;
                    let this_ = this.regState.getReg(inst.regs[0]);
                    let arg = this.regState.getReg(inst.regs[1]);
                    this.regState.acc = this.mirBlock.push(new MirCallThis(target, this_, [arg]));
                    break;
                }
                case AbcOp.CALLTHIS2: {
                    let target = this.regState.acc;
                    let this_ = this.regState.getReg(inst.regs[0]);
                    let args = [this.regState.getReg(inst.regs[1]), this.regState.getReg(inst.regs[2])];
                    this.regState.acc = this.mirBlock.push(new MirCallThis(target, this_, args));
                    break;
                }
                case AbcOp.CALLTHIS3: {
                    let target = this.regState.acc;
                    let this_ = this.regState.getReg(inst.regs[0]);
                    let args = [this.regState.getReg(inst.regs[1]), this.regState.getReg(inst.regs[2]), this.regState.getReg(inst.regs[3])];
                    this.regState.acc = this.mirBlock.push(new MirCallThis(target, this_, args));
                    break;
                }
                case AbcOp.APPLY: {
                    let target = this.regState.acc;
                    let this_ = this.regState.getReg(inst.regs[0]);
                    let args = this.regState.getReg(inst.regs[1]);
                    this.regState.acc = this.mirBlock.push(new MirApply(target, this_, args));
                    break;
                }
                case AbcOp.CALLTHISRANGE: {
                    let target = this.regState.acc;
                    let this_ = inst.regs[0];
                    let argNum = inst.imms[1];
                    let args: MirStmt[] = [];
                    for (let i = 1; i <= argNum; i++) {
                        args.push(this.regState.getReg(this_ + i));
                    }
                    this.regState.acc = this.mirBlock.push(new MirCallThis(target, this.regState.getReg(this_), args));
                    break;
                }
                case AbcOp.WIDE_CALLTHISRANGE: {
                    let target = this.regState.acc;
                    let this_ = inst.regs[0];
                    let argNum = inst.imms[0];
                    let args: MirStmt[] = [];
                    for (let i = 1; i <= argNum; i++) {
                        args.push(this.regState.getReg(this_ + i));
                    }
                    this.regState.acc = this.mirBlock.push(new MirCallThis(target, this.regState.getReg(this_), args));
                    break;
                }
                case AbcOp.CALLARG0: {
                    let target = this.regState.acc;
                    this.regState.acc = this.mirBlock.push(new MirCall(target, []));
                    break;
                }
                case AbcOp.CALLARG1: {
                    let target = this.regState.acc;
                    let arg = this.regState.getReg(inst.regs[0]);
                    this.regState.acc = this.mirBlock.push(new MirCall(target, [arg]));
                    break;
                }
                case AbcOp.CALLARGS2: {
                    let target = this.regState.acc;
                    let args = [this.regState.getReg(inst.regs[0]), this.regState.getReg(inst.regs[1])];
                    this.regState.acc = this.mirBlock.push(new MirCall(target, args));
                    break;
                }
                case AbcOp.CALLARGS3: {
                    let target = this.regState.acc;
                    let args = [this.regState.getReg(inst.regs[0]), this.regState.getReg(inst.regs[1]), this.regState.getReg(inst.regs[2])];
                    this.regState.acc = this.mirBlock.push(new MirCall(target, args));
                    break;
                }
                case AbcOp.CALLRANGE: {
                    let target = this.regState.acc;
                    let argStart = inst.regs[0];
                    let argNum = inst.imms[1];
                    let args: MirStmt[] = [];
                    for (let i = 0; i < argNum; i++) {
                        let arg = this.regState.getReg(argStart + i);
                        args.push(arg);
                    }
                    this.regState.acc = this.mirBlock.push(new MirCall(target, args));
                    break;
                }
                case AbcOp.WIDE_CALLRANGE: {
                    let target = this.regState.acc;
                    let argStart = inst.regs[0];
                    let argNum = inst.imms[0];
                    let args: MirStmt[] = [];
                    for (let i = 0; i < argNum; i++) {
                        let arg = this.regState.getReg(argStart + i);
                        args.push(arg);
                    }
                    this.regState.acc = this.mirBlock.push(new MirCall(target, args));
                    break;
                }
                case AbcOp.SUPERCALLTHISRANGE: {
                    let argStart = inst.regs[0];
                    let argNum = inst.imms[1];
                    let args: MirStmt[] = [];
                    for (let i = 0; i < argNum; i++) {
                        args.push(this.regState.getReg(argStart + i));
                    }
                    this.regState.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.SuperCallThis, args));
                    break;
                }
                case AbcOp.WIDE_SUPERCALLTHISRANGE: {
                    let argStart = inst.regs[0];
                    let argNum = inst.imms[0];
                    let args: MirStmt[] = [];
                    for (let i = 0; i < argNum; i++) {
                        args.push(this.regState.getReg(argStart + i));
                    }
                    this.regState.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.SuperCallThis, args));
                    break;
                }
                case AbcOp.SUPERCALLSPREAD: {
                    let args = this.regState.getReg(inst.regs[0]);
                    this.regState.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.SuperCall, [this.regState.acc, args]));
                    break;
                }
                case AbcOp.SUPERCALLARROWRANGE: {
                    let argStart = inst.regs[0];
                    let argNum = inst.imms[1];
                    let args: MirStmt[] = [];
                    for (let i = 0; i < argNum; i++) {
                        args.push(this.regState.getReg(argStart + i));
                    }
                    this.regState.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.SuperCall, [this.regState.acc, ...args]));
                    break;
                }
                case AbcOp.WIDE_SUPERCALLARROWRANGE: {
                    let argStart = inst.regs[0];
                    let argNum = inst.imms[0];
                    let args: MirStmt[] = [];
                    for (let i = 0; i < argNum; i++) {
                        args.push(this.regState.getReg(argStart + i));
                    }
                    this.regState.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.SuperCall, [this.regState.acc, ...args]));
                    break;
                }
                case AbcOp.CALLRUNTIME_SUPERCALLFORWARDALLARGS: {
                    let args = this.funcBuilder.getOrInitCtx(MirContextSymbol.Arguments);
                    this.regState.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.SuperCallSpread, [args]));
                    break;
                }
                // ----------------call end----------------
                // ----------------async begin----------------
                case AbcOp.ASYNCFUNCTIONRESOLVE: {
                    let asyncFunc = this.regState.getReg(inst.regs[0]);
                    let value = this.regState.acc;
                    this.regState.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.AsyncFunctionResolve, [asyncFunc, value]));
                    break;
                }
                case AbcOp.ASYNCFUNCTIONREJECT: {
                    let asyncFunc = this.regState.getReg(inst.regs[0]);
                    let value = this.regState.acc;
                    this.regState.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.AsyncFunctionReject, [asyncFunc, value]));
                    break;
                }
                case AbcOp.ASYNCGENERATORREJECT: {
                    let generator = this.regState.getReg(inst.regs[0]);
                    let error = this.regState.acc;
                    this.regState.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.AsyncGeneratorReject, [generator, error]));
                    break;
                }
                case AbcOp.ASYNCFUNCTIONENTER: {
                    this.regState.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.AsyncFunctionEnter, []));
                    break;
                }
                case AbcOp.ASYNCGENERATORRESOLVE: {
                    let generator = this.regState.getReg(inst.regs[0]);
                    let value = this.regState.getReg(inst.regs[1]);
                    let done = this.regState.getReg(inst.regs[2]);
                    this.regState.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.AsyncGeneratorResolve, [generator, value, done]));
                    break;
                }
                case AbcOp.ASYNCFUNCTIONAWAITUNCAUGHT: {
                    let func = this.regState.getReg(inst.regs[0]);
                    this.regState.acc = this.mirBlock.push(new MirInstinct(MirInstinctOp.AwaitExpression, [func, this.regState.acc]));
                    break;
                }
                // ----------------async end----------------
                case AbcOp.DEBUGGER: {
                    Asserts.pass('debugger');
                    break;
                }
                case AbcOp.NOP: {
                    Asserts.pass('nop');
                    break;
                }
                // ----------------throw if begin----------------
                case AbcOp.THROW_IFSUPERNOTCORRECTCALL:
                case AbcOp.THROW_UNDEFINEDIFHOLEWITHNAME:
                case AbcOp.THROW_IFNOTOBJECT:
                case AbcOp.THROW_UNDEFINEDIFHOLE: {
                    // pass
                    Asserts.pass('throw if');
                    break;
                }
                // ----------------throw if end----------------
                // ----------------throw begin----------------
                case AbcOp.THROW: {
                    let value = this.regState.acc;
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
                    this.mirBlock.push(new MirRet(this.regState.acc));
                    break;
                }
                case AbcOp.INVALID: {
                    // ignore invalid
                    logger.warn(`invalid inst in ${this.defEnv}`);
                    break;
                }
                // ----------------return end----------------
                default: {
                    Asserts.todo(`${HAPLER_UPGRADE_NOTATION} unimplement ${inst}`);
                }
            }
        }
        return new BlockState(this.regState, this.mirBlock);
    }
}
