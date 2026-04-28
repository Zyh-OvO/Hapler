import {
    MirArray,
    MirBigInt,
    MirBin,
    MirCall,
    MirCond,
    MirContext,
    MirCopy,
    MirDefClass,
    MirDefFunc,
    MirError,
    MirGet,
    MirGetSuper,
    MirNew,
    MirInstinct,
    MirLexVar,
    MirMeta,
    MirNum,
    MirObject,
    MirRegex,
    MirRet,
    MirSet,
    MirSetSuper,
    MirStmt,
    MirStr,
    MirThrow,
    MirUni,
    MirVar,
    MirAwait,
    MirGoto,
    MirCatch,
} from '../../model/mir/Mir';
import { ArkBlockBuilder } from './ArkBlockBuilder';
import { ArkFileBuilder } from './ArkFileBuilder';
import { AbstractArkMethodBuilder } from './ArkMethodBuilder';
import Logger, { LOG_MODULE_TYPE } from '../../../utils/logger';
import { MirBinOp, MirContextSymbol, MirInstinctOp, MirUniOp } from '../../model/mir/MirOp';
import { Constant } from '../../../core/base/Constant';
import {
    ArkConditionExpr,
    RelationalBinaryOperator,
    AbstractInvokeExpr,
    ArkInstanceInvokeExpr,
    ArkNewExpr,
    ArkStaticInvokeExpr,
    ArkUnopExpr,
    UnaryOperator,
    ArkTypeOfExpr,
    ArkNormalBinopExpr,
    ArkInstanceOfExpr,
    ArkNewArrayExpr,
    NormalBinaryOperator,
    ArkAwaitExpr,
} from '../../../core/base/Expr';
import { Local } from '../../../core/base/Local';
import {
    ArkInstanceFieldRef,
    AbstractRef,
    ArkArrayRef,
    ArkCaughtExceptionRef,
    ArkStaticFieldRef,
} from '../../../core/base/Ref';
import { Stmt, ArkAssignStmt, ArkInvokeStmt, ArkIfStmt, ArkReturnStmt, ArkThrowStmt } from '../../../core/base/Stmt';
import {
    UnknownType,
    ClassType,
    StringType,
    NumberType,
    AnyType,
    UnionType,
    Type,
    FunctionType,
} from '../../../core/base/Type';
import { Value } from '../../../core/base/Value';
import { UNKNOWN_CLASS_NAME, UNKNOWN_METHOD_NAME } from '../../../core/common/Const';
import { ValueUtil } from '../../../core/common/ValueUtil';
import { ArkMethod } from '../../../core/model/ArkMethod';
import {
    FieldSignature,
    ClassSignature,
    FileSignature,
    MethodSignature,
    MethodSubSignature,
} from '../../../core/model/ArkSignature';
import { ArkInstinct } from '../../model/arkir/ArkInstinct';
import { ArkClass } from '../../../core/model/ArkClass';
import { CONSTRUCTOR_NAME, SUPER_NAME } from '../../../core/common/TSConst';
import { DebugAsserts } from '../../utils/DebugAsserts';

const logger = Logger.getLogger(LOG_MODULE_TYPE.HAPLER, 'ArkStmtBuilder');

export class ArkStmtBuilder {
    arkBlockBuilder: ArkBlockBuilder;

    constructor(arkBlockBuilder: ArkBlockBuilder) {
        this.arkBlockBuilder = arkBlockBuilder;
    }

    getMethodBuilder(): AbstractArkMethodBuilder {
        return this.arkBlockBuilder.arkMethodBuilder;
    }

    getFileBuilder(): ArkFileBuilder {
        return this.arkBlockBuilder.arkMethodBuilder.arkFileBuilder;
    }

    stmt(mirStmt: MirStmt): Stmt {
        if (mirStmt instanceof MirInstinct) {
            return this.toAssignStmt(mirStmt);
        } else if (mirStmt instanceof MirCopy) {
            let source = mirStmt.from();
            let target = mirStmt.to();
            let left = this.getMethodBuilder().getOrInit(target);
            let right = this.expr(source);
            let assStmt = new ArkAssignStmt(left, right);
            left.setDeclaringStmt(assStmt);
            return assStmt;
        } else if (mirStmt instanceof MirRet) {
            let retValue = this.expr(mirStmt.value());
            if (retValue instanceof Local || retValue instanceof Constant) {
                return new ArkReturnStmt(retValue);
            }
            let local = this.createLocal();
            let assStmt = new ArkAssignStmt(local, retValue);
            local.setDeclaringStmt(assStmt);
            this.arkBlockBuilder.push(assStmt);
            return new ArkReturnStmt(local);
        } else if (mirStmt instanceof MirGoto) {
            return null as any;
        } else if (mirStmt instanceof MirCond) {
            let cond = this.caseCond(mirStmt.cond());
            if (!cond) {
                let val = this.makeArg(mirStmt.cond());
                cond = new ArkConditionExpr(val, ValueUtil.getBooleanConstant(false), RelationalBinaryOperator.InEquality);
            }
            return new ArkIfStmt(cond!);
        } else if (mirStmt instanceof MirCall) {
            let expr = this.caseCall(mirStmt);
            return new ArkInvokeStmt(expr);
        } else if (mirStmt instanceof MirSet) {
            let field = this.caseField(mirStmt);
            return new ArkAssignStmt(field, this.expr(mirStmt.value()));
        } else if (mirStmt instanceof MirDefFunc) {
            this.caseDefFunc(mirStmt);
        } else if (mirStmt instanceof MirDefClass) {
            this.caseDefClass(mirStmt);
        } else if (mirStmt instanceof MirObject) {
            this.caseObject(mirStmt);
            return null as any;
        } else if (mirStmt instanceof MirNew) {
            this.caseNew(mirStmt);
            return null as any;
        } else if (mirStmt instanceof MirArray) {
            this.caseArray(mirStmt);
            return null as any;
        } else if (mirStmt instanceof MirThrow) {
            return new ArkThrowStmt(this.expr(mirStmt.error()));
        } else if (mirStmt instanceof MirAwait) {
            return this.toAssignStmt(mirStmt);
        }
        return this.toAssignStmt(mirStmt);
    }

    private toAssignStmt(mirStmt: MirStmt): ArkAssignStmt {
        let mirValue = this.expr(mirStmt);
        let tmpVar = this.createLocal();
        let assStmt = new ArkAssignStmt(tmpVar, mirValue);
        tmpVar.setDeclaringStmt(assStmt);
        return assStmt;
    }

    unkMethodSignature(methodName: string = UNKNOWN_METHOD_NAME): MethodSignature {
        return new MethodSignature(new ClassSignature(UNKNOWN_CLASS_NAME, FileSignature.DEFAULT), new MethodSubSignature(methodName, [], UnknownType.getInstance()));
    }

    getES2015FileSignature(): FileSignature {
        return new FileSignature('ES2015', 'BuiltinClass');
    }

    caseCond(cond: MirStmt): ArkConditionExpr | undefined {
        if (cond instanceof MirBin) {
            let op = this.mirOp2RelationBinOp(cond.op(), true);
            if (!op) {
                return undefined;
            }
            let op1 = this.makeArg(cond.left());
            let op2 = this.makeArg(cond.right());
            return new ArkConditionExpr(op1, op2, op);
        }
        logger.warn('key not MirBin');
        return undefined;
    }

    caseField(mirSet: MirSet): AbstractRef {
        let base = this.makeLocal(this.expr(mirSet.obj()));
        if (mirSet instanceof MirSetSuper) {
            let super_ = this.getMethodBuilder().getOrInitCtx(MirContextSymbol.Super);
            base = this.getMethodBuilder().getOrInit(super_);
        }
        let key = mirSet.key();
        if (key instanceof MirStr) {
            let fieldSig = new FieldSignature(key.value, new ClassSignature(UNKNOWN_CLASS_NAME, FileSignature.DEFAULT), UnknownType.getInstance());
            return new ArkInstanceFieldRef(base, fieldSig);
        } else {
            let index = this.expr(key);
            return new ArkArrayRef(base, index);
        }
    }

    makeArg(mirStmt: MirStmt): Local | Constant {
        let argExpr = this.expr(mirStmt);
        if (argExpr instanceof Local || argExpr instanceof Constant) {
            return argExpr;
        }
        return this.makeLocal(argExpr);
    }

    caseCall(mirCall: MirCall): AbstractInvokeExpr {
        let mirCallee = mirCall.callee();
        let args = [];
        for (let arg of mirCall.args()) {
            args.push(this.makeArg(arg));
        }
        if (mirCallee instanceof MirGet) {
            let key = mirCallee.key();
            let obj = mirCallee.obj();
            if (key instanceof MirStr) {
                if (obj instanceof MirDefClass) {
                    let clsSign = this.getFileBuilder().getOrInitArkClass(obj).getSignature();
                    let mtdSign = new MethodSignature(clsSign, new MethodSubSignature(key.value, [], UnknownType.getInstance()));
                    return new ArkStaticInvokeExpr(mtdSign, args);
                } else {
                    let caller = this.expr(obj);
                    let localCaller = this.makeLocal(caller);
                    let subSig = new MethodSubSignature(key.value, [], UnknownType.getInstance());
                    let methodSig = new MethodSignature(new ClassSignature(UNKNOWN_CLASS_NAME, FileSignature.DEFAULT), subSig);
                    return new ArkInstanceInvokeExpr(localCaller, methodSig, args);
                }
            }
        } else if (mirCallee instanceof MirLexVar || mirCallee instanceof MirVar) {
            return new ArkStaticInvokeExpr(this.unkMethodSignature(mirCallee.name), args);
        }
        let caller = this.expr(mirCall.callee());
        let localCaller = this.makeLocal(caller);
        return new ArkStaticInvokeExpr(this.unkMethodSignature(localCaller.getName()), args);
    }

    caseGet(mirGet: MirGet): AbstractRef {
        let obj = mirGet.obj();
        let key = mirGet.key();
        if (key instanceof MirStr) {
            if (obj instanceof MirDefClass) {
                let clsSign = this.getFileBuilder().getOrInitArkClass(obj).getSignature();
                return new ArkStaticFieldRef(new FieldSignature(key.value, clsSign, UnknownType.getInstance()));
            } else {
                let base = this.makeLocal(this.expr(mirGet.obj()));
                return new ArkInstanceFieldRef(base, new FieldSignature(key.value, new ClassSignature(UNKNOWN_CLASS_NAME, FileSignature.DEFAULT), UnknownType.getInstance()));
            }
        } else {
            let base = this.makeLocal(this.expr(mirGet.obj()));
            let index = this.expr(key);
            return new ArkArrayRef(base, index);
        }
    }

    caseNewObj(classType: ClassType, mirStmtArgs: MirStmt[]): Local {
        let newExpr = new ArkNewExpr(classType);
        let newLocal = this.makeLocal(newExpr);
        let args = [];
        for (let arg of mirStmtArgs) {
            args.push(this.makeArg(arg));
        }
        let invokeExpr = new ArkInstanceInvokeExpr(newLocal, new MethodSignature(classType.getClassSignature(), new MethodSubSignature(CONSTRUCTOR_NAME, [], classType)), args);
        this.arkBlockBuilder.push(new ArkAssignStmt(newLocal, invokeExpr));

        return newLocal;
    }

    caseObject(mirStmt: MirObject): Local {
        let arkClass = this.getFileBuilder().buildAnonymousClass(mirStmt);
        return this.caseNewObj(new ClassType(arkClass.getSignature()), mirStmt.values());
    }

    caseNew(mirNew: MirNew): Local {
        let defClass = mirNew.defClass();
        if (defClass instanceof MirGet) {
            let base = defClass.obj();
            let key = defClass.key();
            if (key instanceof MirStr) {
                if (base === MirMeta.GLOBAL) {
                    let classSig = new ClassSignature(key.value, FileSignature.DEFAULT);
                    let classType = new ClassType(classSig);
                    return this.caseNewObj(classType, mirNew.args());
                } else if (base instanceof MirVar) {
                    let classSig = new ClassSignature(`${base.name}.${key.value}`, FileSignature.DEFAULT);
                    let classType = new ClassType(classSig);
                    return this.caseNewObj(classType, mirNew.args());
                }
            }
        } else if (defClass instanceof MirDefClass) {
            let cls = this.caseDefClass(defClass);
            let classSig = cls.getSignature();
            let classType = new ClassType(classSig);
            return this.caseNewObj(classType, mirNew.args());
        } else if (defClass instanceof MirVar || defClass instanceof MirLexVar) {
            let classSig = new ClassSignature(defClass.name, FileSignature.DEFAULT);
            let classType = new ClassType(classSig);

            return this.caseNewObj(classType, mirNew.args());
        }

        let methodSig = ArkInstinct.getMethodSignature(ArkInstinct.DYNAMIC_NEW);

        let args = [this.makeArg(defClass)];
        for (let arg of mirNew.args()) {
            args.push(this.makeArg(arg));
        }

        let newLocal = this.makeLocal(new ArkStaticInvokeExpr(methodSig, args));
        return newLocal;
    }

    caseArray(mirArray: MirArray): Local {
        let exprs: Value[] = [];
        for (let item of mirArray.items()) {
            exprs.push(this.expr(item));
        }
        let exprTypes: Set<Type> = new Set();
        for (let expr of exprs) {
            exprTypes.add(expr.getType());
        }
        let arrBaseType: Type = AnyType.getInstance();
        if (exprTypes.size === 1) {
            arrBaseType = exprTypes.keys().next().value!;
        } else if (exprTypes.size > 1) {
            arrBaseType = new UnionType(Array.from(exprTypes));
        }
        let newArrExpr = new ArkNewArrayExpr(arrBaseType, new Constant(exprs.length.toString(), NumberType.getInstance()), true);
        let arrLocal = this.makeLocal(newArrExpr);

        for (let [index, expr] of exprs.entries()) {
            let indexConst = new Constant(index.toString(), NumberType.getInstance());
            let arrRef = new ArkArrayRef(arrLocal, indexConst);
            this.arkBlockBuilder.push(new ArkAssignStmt(arrRef, expr));
        }

        return arrLocal;
    }

    caseInstinct(mir: MirInstinct): Value {
        switch (mir.name) {
            case MirInstinctOp.IsFalse: {
                let arg = this.expr(mir.useAt(0));
                return new ArkUnopExpr(arg, UnaryOperator.LogicalNot);
            }
            case MirInstinctOp.SuperCall: {
                let args: Value[] = [];
                let margs = mir.args();
                // the first arg is function object, should be skipped
                for (const arg of margs.slice(1)) {
                    args.push(this.makeArg(arg));
                }
                const superClassName = this.getMethodBuilder().arkClassBuilder?.arkClass.getSuperClassName();
                DebugAsserts.assert(superClassName !== undefined, 'super class should not be undefined for SuperCall');
                const superClassSig = new ClassSignature(superClassName!, FileSignature.DEFAULT);
                const superMethodSig = new MethodSignature(superClassSig, new MethodSubSignature(CONSTRUCTOR_NAME, [], UnknownType.getInstance()));
                const superLocal = this.getMethodBuilder().getLocal(SUPER_NAME) ?? this.createLocal(SUPER_NAME);
                return new ArkInstanceInvokeExpr(superLocal, superMethodSig, args);
            }
            case MirInstinctOp.SuperCallThis: {
                let args: Value[] = [];
                let margs = mir.args();
                for (const arg of margs) {
                    args.push(this.makeArg(arg));
                }
                const superClassName = this.getMethodBuilder().arkClassBuilder?.arkClass.getSuperClassName();
                DebugAsserts.assert(superClassName !== undefined, 'super class should not be undefined for SuperCall');
                const superClassSig = new ClassSignature(superClassName!, FileSignature.DEFAULT);
                const superMethodSig = new MethodSignature(superClassSig, new MethodSubSignature(CONSTRUCTOR_NAME, [], UnknownType.getInstance()));
                const superLocal = this.getMethodBuilder().getLocal(SUPER_NAME) ?? this.createLocal(SUPER_NAME);
                return new ArkInstanceInvokeExpr(superLocal, superMethodSig, args);
            }
            default: {
                let methodSig = ArkInstinct.getMethodSignature(MirInstinctOp[mir.name]);
                let args = [];
                for (let arg of mir.args()) {
                    args.push(this.makeArg(arg));
                }
                return new ArkStaticInvokeExpr(methodSig, args);
            }
        }
    }

    caseDefFunc(mirDefFunc: MirDefFunc): ArkMethod {
        return this.getMethodBuilder().getOrInitArkMethod(mirDefFunc);
    }

    caseDefClass(mirDefClass: MirDefClass): ArkClass {
        return this.getFileBuilder().getOrInitArkClass(mirDefClass);
    }

    createLocal(name?: string): Local {
        let local = new Local(name ?? this.getNextTmpVarName());
        this.getMethodBuilder().addLocal(local);
        return local;
    }

    makeLocal(value: Value, name?: string): Local {
        let local;
        if (value instanceof Local) {
            local = value;
        } else if (value instanceof Constant) {
            local = this.createLocal(name);
            let assStmt = new ArkAssignStmt(local, value);
            local.setDeclaringStmt(assStmt);
            this.arkBlockBuilder.push(assStmt);
        } else {
            local = this.createLocal(name);
            this.getMethodBuilder().setValueLocal(value, local);
            let assStmt = new ArkAssignStmt(local, value);
            local.setDeclaringStmt(assStmt);
            this.arkBlockBuilder.push(assStmt);
        }
        return local;
    }

    expr(mirStmt: MirStmt): Value {
        if (mirStmt instanceof MirDefClass) {
            let arkClass = this.caseDefClass(mirStmt);
            let local = this.createLocal(arkClass.getName());
            local.setType(new ClassType(arkClass.getSignature()));
            return local;
        } else if (mirStmt instanceof MirDefFunc) {
            let arkMethod = this.caseDefFunc(mirStmt);
            let local = this.createLocal(arkMethod.getName());
            local.setType(new FunctionType(arkMethod.getSignature()));
            return local;
        } else if (mirStmt instanceof MirMeta) {
            return ArkInstinct.getMeta(mirStmt)!;
        } else if (mirStmt instanceof MirContext) {
            // todo: MirContextName
            switch (mirStmt.symbol) {
                case MirContextSymbol.FunctionObject:
                case MirContextSymbol.NewTarget:
                case MirContextSymbol.This:
                case MirContextSymbol.Super:
                case MirContextSymbol.Arguments:
                case MirContextSymbol.RestArgs:
                default:
                    return this.getMethodBuilder().getOrInit(mirStmt);
            }
        } else if (mirStmt instanceof MirRegex) {
            return new Constant(mirStmt.getRegExpString(), new ClassType(new ClassSignature('RegExp', this.getES2015FileSignature())));
        } else if (mirStmt instanceof MirCatch) {
            return new ArkCaughtExceptionRef(UnknownType.getInstance());
        } else if (mirStmt instanceof MirInstinct) {
            return this.caseInstinct(mirStmt)!;
        } else if (mirStmt instanceof MirStr) {
            return new Constant(mirStmt.value, StringType.getInstance());
        } else if (mirStmt instanceof MirNum) {
            return new Constant(mirStmt.value.toString(), NumberType.getInstance());
        } else if (mirStmt instanceof MirBigInt) {
            let methodSig = new MethodSignature(new ClassSignature(UNKNOWN_CLASS_NAME, FileSignature.DEFAULT), new MethodSubSignature('BigInt', [], UnknownType.getInstance()));
            let expr = new ArkStaticInvokeExpr(methodSig, [new Constant(mirStmt.value.toString(), StringType.getInstance())]);
            return expr;
        } else if (mirStmt instanceof MirLexVar) {
            return this.getMethodBuilder().getOrInit(mirStmt);
        } else if (mirStmt instanceof MirVar) {
            return this.getMethodBuilder().getOrInit(mirStmt);
        } else if (mirStmt instanceof MirError) {
            let classSig = new ClassSignature('Error', FileSignature.DEFAULT);
            let classType = new ClassType(classSig);
            let errLocal = this.caseNewObj(classType, [new MirStr(mirStmt.name)]);
            return errLocal;
        } else if (mirStmt instanceof MirUni) {
            let rand = this.expr(mirStmt.rand());
            let operator = this.mirOp2UnaryOp(mirStmt.op());
            if (operator) {
                return new ArkUnopExpr(rand, operator);
            }
            switch (mirStmt.op()) {
                case MirUniOp.TypeOf:
                    return new ArkTypeOfExpr(rand);
                case MirUniOp.Spread: {
                    let randLocal = this.makeLocal(rand);
                    return this.createLocal(`...${randLocal.getName()}`);
                }
                default: {
                    logger.error(`unsupported opcode ${mirStmt.op()}`);
                    return this.createLocal(`%v$${mirStmt.constructor.name}$${mirStmt.id()}`);
                }
            }
        } else if (mirStmt instanceof MirBin) {
            let op1 = this.makeArg(mirStmt.left());
            let op2 = this.makeArg(mirStmt.right());
            let normalOp = this.mirOp2ArkNormalBinOp(mirStmt.op());
            if (normalOp) {
                return new ArkNormalBinopExpr(op1, op2, normalOp);
            }
            let condOp = this.mirOp2RelationBinOp(mirStmt.op());
            if (condOp) {
                return new ArkConditionExpr(op1, op2, condOp);
            }
            switch (mirStmt.op()) {
                case MirBinOp.InstanceOf:
                    return new ArkInstanceOfExpr(op1, op2.getType());
                case MirBinOp.Delete: {
                    // todo: if right is str
                    let methodSig = ArkInstinct.getMethodSignature(ArkInstinct.DYNAMIC_DELETE);
                    let args = [this.makeArg(mirStmt.left()), this.makeArg(mirStmt.right())];
                    return new ArkStaticInvokeExpr(methodSig, args);
                }
                default:
                    logger.error(`unsupported opcode ${mirStmt.op()}`);
                    return this.createLocal(`%v$${mirStmt.constructor.name}$${mirStmt.id()}`);
            }
        } else if (mirStmt instanceof MirCall) {
            let invokeExpr = this.caseCall(mirStmt);
            return invokeExpr;
        } else if (mirStmt instanceof MirGetSuper) {
            let super_ = this.getMethodBuilder().getOrInitCtx(MirContextSymbol.Super);
            let superLocal = this.getMethodBuilder().getOrInit(super_);
            let index = this.expr(mirStmt.key());
            return new ArkArrayRef(superLocal, index);
        } else if (mirStmt instanceof MirGet) {
            return this.caseGet(mirStmt);
        } else if (mirStmt instanceof MirObject) {
            /*
             * 1. create a anonymous class(genAnonymousClassName)
             * 2. create instInit method and constructor
             * 3. arkNewExpr
             * 4. arkInvokeStmt
             * 5. arkAssignStmt
             */
            return this.caseObject(mirStmt);
        } else if (mirStmt instanceof MirNew) {
            /*
             * 1. %0 = arkNewExpr(classType)
             * 2. %0 = arkInvokeExpr(%0.constructor)
             * 3. var = %0
             */
            return this.caseNew(mirStmt);
        } else if (mirStmt instanceof MirArray) {
            return this.caseArray(mirStmt);
        } else if (mirStmt instanceof MirAwait) {
            let expr = this.expr(mirStmt.promise());
            return new ArkAwaitExpr(expr);
        }
        return this.createLocal(`%v$${mirStmt.constructor.name}$${mirStmt.id()}`);
    }

    getNextTmpVarName(): string {
        return `%t$${this.getMethodBuilder().getNextTmpVar()}`;
    }

    mirOp2UnaryOp(mirUniOp: MirUniOp, mustBe: boolean = false): UnaryOperator | undefined {
        switch (mirUniOp) {
            case MirUniOp.Not:
                return UnaryOperator.LogicalNot;
            case MirUniOp.Neg:
                return UnaryOperator.Neg;
            default:
                if (mustBe) {
                    logger.error(`unsupported opcode ${mirUniOp}`);
                }
                return undefined;
        }
    }

    mirOp2ArkNormalBinOp(mirBinOp: MirBinOp, mustBe: boolean = false): NormalBinaryOperator | undefined {
        switch (mirBinOp) {
            case MirBinOp.Add:
                return NormalBinaryOperator.Addition;
            case MirBinOp.Sub:
                return NormalBinaryOperator.Subtraction;
            case MirBinOp.Mul:
                return NormalBinaryOperator.Multiplication;
            case MirBinOp.Div:
                return NormalBinaryOperator.Division;
            case MirBinOp.Mod:
                return NormalBinaryOperator.Remainder;
            case MirBinOp.And:
                return NormalBinaryOperator.BitwiseAnd;
            case MirBinOp.Or:
                return NormalBinaryOperator.BitwiseOr;
            case MirBinOp.Xor:
                return NormalBinaryOperator.BitwiseXor;
            case MirBinOp.Shl:
                return NormalBinaryOperator.LeftShift;
            case MirBinOp.Shr:
                return NormalBinaryOperator.UnsignedRightShift;
            case MirBinOp.Ashr:
                return NormalBinaryOperator.RightShift;
            case MirBinOp.Exp:
                return NormalBinaryOperator.Exponentiation;
            default:
                if (mustBe) {
                    logger.error(`unsupported opcode ${mirBinOp}`);
                }
                return undefined;
        }
    }

    mirOp2RelationBinOp(mirBinOp: MirBinOp, mustBe: boolean = false): RelationalBinaryOperator | undefined {
        switch (mirBinOp) {
            case MirBinOp.Less:
                return RelationalBinaryOperator.LessThan;
            case MirBinOp.LessEq:
                return RelationalBinaryOperator.LessThanOrEqual;
            case MirBinOp.Greater:
                return RelationalBinaryOperator.GreaterThan;
            case MirBinOp.GreaterEq:
                return RelationalBinaryOperator.GreaterThanOrEqual;
            case MirBinOp.Eq:
                return RelationalBinaryOperator.Equality;
            case MirBinOp.StrictEq:
                return RelationalBinaryOperator.StrictEquality;
            case MirBinOp.NotEq:
                return RelationalBinaryOperator.InEquality;
            case MirBinOp.StrictNotEq:
                return RelationalBinaryOperator.StrictInequality;
            case MirBinOp.IsIn:
                return RelationalBinaryOperator.isPropertyOf;
            default:
                if (mustBe) {
                    logger.warn(`unsupported opcode ${mirBinOp}`);
                }
                return undefined;
        }
    }
}
