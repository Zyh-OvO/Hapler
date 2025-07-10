import { MirArray, MirBigInt, MirBin, MirCall, MirCond, MirContext, MirCopy, MirDefClass, MirDefFunc, MirError, MirGet, MirGetSuper, MirNew, MirInstinct, MirLexVar, MirMeta, MirNum, MirObject, MirRegex, MirRet, MirSet, MirSetSuper, MirStmt, MirStr, MirThrow, MirUni, MirVar, MirAwait } from "../../model/mir/Mir";
import { DebugAsserts } from "../../utils/DebugAsserts";
import { ArkBlockBuilder } from "./ArkBlockBuilder";
import { ArkFileBuilder } from "./ArkFileBuilder";
import { ArkMethodBuilder } from "./ArkMethodBuilder";
import Logger, { LOG_MODULE_TYPE } from '../../../utils/logger';
import { MirBinOp, MirContextSymbol, MirInstinctOp, MirUniOp } from "../../model/mir/MirOp";
import { Constant } from "../../../core/base/Constant";
import { ArkConditionExpr, RelationalBinaryOperator, AbstractInvokeExpr, ArkInstanceInvokeExpr, ArkNewExpr, ArkStaticInvokeExpr, ArkUnopExpr, UnaryOperator, ArkTypeOfExpr, ArkNormalBinopExpr, ArkInstanceOfExpr, ArkNewArrayExpr, NormalBinaryOperator, ArkAwaitExpr } from "../../../core/base/Expr";
import { Local } from "../../../core/base/Local";
import { ArkInstanceFieldRef, AbstractRef, ArkArrayRef, ArkThisRef } from "../../../core/base/Ref";
import { Stmt, ArkAssignStmt, ArkInvokeStmt, ArkIfStmt, ArkReturnStmt, ArkThrowStmt, ArkReturnVoidStmt } from "../../../core/base/Stmt";
import { UnknownType, ClassType, StringType, NumberType, AnyType, UnionType, Type, FunctionType } from "../../../core/base/Type";
import { Value } from "../../../core/base/Value";
import { UNKNOWN_CLASS_NAME, UNKNOWN_PROJECT_NAME, UNKNOWN_FILE_NAME, UNKNOWN_METHOD_NAME, INSTANCE_INIT_METHOD_NAME } from "../../../core/common/Const";
import { ValueUtil } from "../../../core/common/ValueUtil";
import { BasicBlock } from "../../../core/graph/BasicBlock";
import { Cfg } from "../../../core/graph/Cfg";
import { ArkBody } from "../../../core/model/ArkBody";
import { ArkField, FieldCategory } from "../../../core/model/ArkField";
import { ArkMethod } from "../../../core/model/ArkMethod";
import { FieldSignature, ClassSignature, FileSignature, MethodSignature, MethodSubSignature } from "../../../core/model/ArkSignature";
import { ArkInstinct } from "../../model/arkir/ArkInstinct";
import { ArkClass } from "../../../core/model/ArkClass";

const logger = Logger.getLogger(LOG_MODULE_TYPE.HAPLER, 'ArkStmtBuilder');

export class ArkStmtBuilder {
    arkBlockBuilder: ArkBlockBuilder;

    constructor(arkBlockBuilder: ArkBlockBuilder) {
        this.arkBlockBuilder = arkBlockBuilder;
    }

    getMethodBuilder(): ArkMethodBuilder {
        return this.arkBlockBuilder.arkMethodBuilder;
    }

    getFileBuilder(): ArkFileBuilder {
        return this.arkBlockBuilder.arkMethodBuilder.arkFileBuilder
    }

    stmt(mirStmt: MirStmt): Stmt {
        if (mirStmt instanceof MirInstinct) {
            return this.toAssignStmt(mirStmt);
        }
        else if (mirStmt instanceof MirCopy) {
            let source = mirStmt.from();
            let target = mirStmt.to();
            let left = this.getMethodBuilder().getOrInit(target);
            let right = this.expr(source);
            let assStmt = new ArkAssignStmt(left, right);
            left.setDeclaringStmt(assStmt);
            return assStmt;
        }
        else if (mirStmt instanceof MirRet) {
            let retValue = this.expr(mirStmt.value());
            if (retValue instanceof Local || retValue instanceof Constant) {
                return new ArkReturnStmt(retValue);
            }
            let local = this.creatLocal();
            let assStmt = new ArkAssignStmt(local, retValue);
            local.setDeclaringStmt(assStmt);
            this.arkBlockBuilder.push(assStmt);
            return new ArkReturnStmt(local);
        }
        else if (mirStmt instanceof MirCond) {
            let cond = this.caseCond(mirStmt.cond());
            if (!cond) {
                let val = this.expr(mirStmt.cond());
                cond = new ArkConditionExpr(val, ValueUtil.getBooleanConstant(false), RelationalBinaryOperator.InEquality);
            }
            return new ArkIfStmt(cond!)
        }
        else if (mirStmt instanceof MirCall) {
            let expr = this.caseCall(mirStmt);
            return new ArkInvokeStmt(expr);
        }
        else if (mirStmt instanceof MirSet) {
            let field = this.caseField(mirStmt);
            return new ArkAssignStmt(field, this.expr(mirStmt.value()));
        }
        else if (mirStmt instanceof MirDefFunc) {
            this.caseDefFunc(mirStmt);
        }
        else if (mirStmt instanceof MirDefClass) {
            this.caseDefClass(mirStmt);
        }
        else if (mirStmt instanceof MirObject) {
            return this.toAssignStmt(mirStmt);
        }
        else if (mirStmt instanceof MirNew) {
            return this.toAssignStmt(mirStmt);
        }
        else if (mirStmt instanceof MirArray) {
            return this.toAssignStmt(mirStmt);
        }
        else if (mirStmt instanceof MirThrow) {
            return new ArkThrowStmt(this.expr(mirStmt.error()));
        }
        else if (mirStmt instanceof MirAwait) {
            return this.toAssignStmt(mirStmt);
        }
        return null as any;
    }

    private toAssignStmt(mirStmt: MirStmt): ArkAssignStmt {
        let mirValue = this.expr(mirStmt);
        let tmpVar = this.creatLocal();
        let assStmt = new ArkAssignStmt(tmpVar, mirValue);
        tmpVar.setDeclaringStmt(assStmt);
        return assStmt;
    }

    getMethodSignature(methodName: string = UNKNOWN_METHOD_NAME): MethodSignature {
        return new MethodSignature(new ClassSignature(UNKNOWN_CLASS_NAME, new FileSignature(UNKNOWN_PROJECT_NAME, UNKNOWN_FILE_NAME)), new MethodSubSignature(methodName, [], UnknownType.getInstance()));
    }

    getES2015FileSignature(): FileSignature {
        return new FileSignature("ES2015", "BuiltinClass");
    }

    caseCond(cond: MirStmt): ArkConditionExpr | undefined {
        if (cond instanceof MirBin) {
            let op = this.mirOp2RelationBinOp(cond.op());
            if (!op) {
                return undefined;
            }
            let op1 = this.expr(cond.left());
            let op2 = this.expr(cond.right());
            return new ArkConditionExpr(op1, op2, op);
        }
        logger.warn("key not MirStr");
        return undefined;
    }

    caseField(mirSet: MirSet): AbstractRef {
        let base = this.makeLocal(this.expr(mirSet.obj()));
        if (mirSet instanceof MirSetSuper) {
            let super_ = this.getMethodBuilder().mirFunc.getOrInitCtx(MirContextSymbol.Super);
            base = this.getMethodBuilder().getOrInit(super_);
        }
        let key = mirSet.key();
        if (key instanceof MirStr) {
            let fieldSig = new FieldSignature(key.value, new ClassSignature(UNKNOWN_CLASS_NAME, new FileSignature(UNKNOWN_PROJECT_NAME, UNKNOWN_FILE_NAME)), UnknownType.getInstance());
            return new ArkInstanceFieldRef(base, fieldSig);
        } else {
            let index = this.expr(key);
            return new ArkArrayRef(base, index);
        }
    }

    makeArg(mirStmt: MirStmt): Value {
        let argExp = this.expr(mirStmt);
        if (argExp instanceof Local) {
            return argExp;
        }
        let local = this.makeLocal(argExp);
        return local;
        // return argExp;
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
                let caller = this.expr(obj);
                let localCaller = this.makeLocal(caller);
                let subSig = new MethodSubSignature(key.value, [], UnknownType.getInstance());
                let methodSig = new MethodSignature(new ClassSignature(UNKNOWN_CLASS_NAME, new FileSignature(UNKNOWN_PROJECT_NAME, UNKNOWN_FILE_NAME)), subSig);
                return new ArkInstanceInvokeExpr(localCaller, methodSig, args);
            }
        } else if (mirCallee instanceof MirLexVar || mirCallee instanceof MirVar) {
            return new ArkStaticInvokeExpr(this.getMethodSignature(mirCallee.name), args);
        }
        let caller = this.expr(mirCall.callee());
        let localCaller = this.makeLocal(caller);
        return new ArkStaticInvokeExpr(this.getMethodSignature(localCaller.getName()), args);
    }

    caseGet(mirGet: MirGet): AbstractRef {
        let base = this.makeLocal(this.expr(mirGet.obj()));
        let key = mirGet.key();
        if (key instanceof MirStr) {
            return new ArkInstanceFieldRef(base, new FieldSignature(key.value, new ClassSignature(UNKNOWN_CLASS_NAME, new FileSignature(UNKNOWN_PROJECT_NAME, UNKNOWN_FILE_NAME)), UnknownType.getInstance()));
        } else {
            let index = this.expr(key);
            return new ArkArrayRef(base, index);
        }
    }

    caseNewClass(classType: ClassType, mirStmtArgs: MirStmt[]): Value {
        let newExpr = new ArkNewExpr(classType);
        let newLocal = this.makeLocal(newExpr);
        let args = [];
        for (let arg of mirStmtArgs) {
            args.push(this.makeArg(arg));
        }
        let invokeExpr = new ArkInstanceInvokeExpr(newLocal, new MethodSignature(classType.getClassSignature(), new MethodSubSignature("constructor", [], classType)), args);
        this.arkBlockBuilder.push(new ArkInvokeStmt(invokeExpr));

        return newLocal;
    }

    caseNewObject(mirStmt: MirObject): Value {
        let arkClass = this.getFileBuilder().addAnonymousClass();

        let props = mirStmt.keys();
        let properties = mirStmt.properties();
        let fieldSigs = [];

        for (let prop of props) {
            let field = new ArkField();
            let fieldSig = new FieldSignature(prop, arkClass.getSignature(), UnknownType.getInstance());
            field.setCategory(FieldCategory.PROPERTY_DECLARATION);
            field.setDeclaringArkClass(arkClass);
            field.setSignature(fieldSig);
            arkClass.addField(field);
            fieldSigs.push(fieldSig);
        }

        // build instInit method
        let instInitMethod = new ArkMethod();
        instInitMethod.setBody(new ArkBody(new Set(), new Cfg()));
        instInitMethod.setDeclaringArkClass(arkClass);
        instInitMethod.setImplementationSignature(new MethodSignature(arkClass.getSignature(), new MethodSubSignature(INSTANCE_INIT_METHOD_NAME, [], UnknownType.getInstance())));
        arkClass.addMethod(instInitMethod);
        let block1 = new BasicBlock();
        block1.setId(0);

        let classType = new ClassType(arkClass.getSignature());
        let thisLocal1 = this.creatLocal("this");
        thisLocal1.setType(classType);
        let thisRef1 = new ArkThisRef(classType);
        let thisStmt1 = new ArkAssignStmt(thisLocal1, thisRef1);
        thisLocal1.setDeclaringStmt(thisStmt1);
        block1.addStmt(thisStmt1);
        instInitMethod.getBody()!.getCfg().setStartingStmt(thisStmt1);

        for (let fieldSig of fieldSigs) {
            let leftOp = new ArkInstanceFieldRef(thisLocal1, fieldSig);
            let stmt = new ArkAssignStmt(leftOp, this.expr(properties.get(fieldSig.getFieldName())!));
            block1.addStmt(stmt);
        }

        let retStmt1 = new ArkReturnVoidStmt();
        block1.addStmt(retStmt1);

        instInitMethod.getBody()!.getCfg().addBlock(block1);
        instInitMethod.getBody()!.getCfg().setDeclaringMethod(instInitMethod);

        // build constructor
        let constructorMethod = new ArkMethod();
        constructorMethod.setBody(new ArkBody(new Set(), new Cfg()));
        constructorMethod.setDeclaringArkClass(arkClass);
        constructorMethod.setImplementationSignature(new MethodSignature(arkClass.getSignature(), new MethodSubSignature("constructor", [], UnknownType.getInstance())));
        arkClass.addMethod(constructorMethod);
        let block2 = new BasicBlock();
        block2.setId(0);

        let thisLocal2 = this.creatLocal("this");
        thisLocal2.setType(classType);
        let thisRef2 = new ArkThisRef(classType);
        let thisStmt2 = new ArkAssignStmt(thisLocal2, thisRef2);
        thisLocal2.setDeclaringStmt(thisStmt2);
        block2.addStmt(thisStmt2);
        constructorMethod.getBody()!.getCfg().setStartingStmt(thisStmt2);

        let invokeExpr = new ArkInstanceInvokeExpr(thisLocal2, new MethodSignature(arkClass.getSignature(), new MethodSubSignature(INSTANCE_INIT_METHOD_NAME, [], UnknownType.getInstance())), []);
        let invokeStmt = new ArkInvokeStmt(invokeExpr);
        block2.addStmt(invokeStmt);

        let retStmt2 = new ArkReturnStmt(thisLocal2);
        block2.addStmt(retStmt2);

        constructorMethod.getBody()!.getCfg().addBlock(block2);
        constructorMethod.getBody()!.getCfg().setDeclaringMethod(constructorMethod);

        return this.caseNewClass(new ClassType(arkClass.getSignature()), mirStmt.values());
    }

    caseNew(mirNew: MirNew): Value {
        let defClass = mirNew.defClass();
        if (defClass instanceof MirGet) {
            let base = defClass.obj();
            let key = defClass.key();
            if (base === MirMeta.GLOBAL && key instanceof MirStr) {
                let classSig = new ClassSignature(key.value, new FileSignature(UNKNOWN_PROJECT_NAME, UNKNOWN_FILE_NAME));
                let classType = new ClassType(classSig);

                return this.caseNewClass(classType, mirNew.args());
            }
        } else if (defClass instanceof MirVar) {
            let classSig = new ClassSignature(defClass.name, new FileSignature(UNKNOWN_PROJECT_NAME, UNKNOWN_FILE_NAME));
            let classType = new ClassType(classSig);

            return this.caseNewClass(classType, mirNew.args());
        }
        let base = this.expr(defClass);

        let methodSig = ArkInstinct.getMethodSignature(ArkInstinct.DYNAMIC_NEW);
        let args = [base];
        for (let arg of mirNew.args()) {
            args.push(this.makeArg(arg));
        }
        return new ArkStaticInvokeExpr(methodSig, args);
    }

    caseInstinct(mir: MirInstinct): Value {
        switch (mir.name) {
            case MirInstinctOp.IsFalse: {
                let arg = this.expr(mir.useAt(0));
                return new ArkUnopExpr(arg, UnaryOperator.LogicalNot);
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
        return this.getFileBuilder().getOrInitDfltClassMethod(mirDefFunc);
    }

    caseDefClass(mirDefClass: MirDefClass): ArkClass {
        return this.getFileBuilder().getOrInitArkClass(mirDefClass);
    }

    creatLocal(name?: string): Local {
        let local = new Local(name ?? this.getNextTmpVarName())
        this.getMethodBuilder().addLocal(local);
        return local;
    }

    makeLocal(value: Value, name?: string): Local {
        let local;
        if (value instanceof Local) {
            local = value;
        }
        else if (value instanceof Constant) {
            local = this.creatLocal(name);
            let assStmt = new ArkAssignStmt(local, value);
            local.setDeclaringStmt(assStmt);
            this.arkBlockBuilder.push(assStmt);
        }
        else {
            local = this.creatLocal(name);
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
            let local = this.creatLocal(arkClass.getName());
            local.setType(new ClassType(arkClass.getSignature()));
            return local;
        }
        else if (mirStmt instanceof MirDefFunc) {
            let arkMethod = this.caseDefFunc(mirStmt);
            let local = this.creatLocal(arkMethod.getName());
            local.setType(new FunctionType(arkMethod.getSignature()));
            return local;
        }
        else if (mirStmt instanceof MirMeta) {
            switch (mirStmt) {
                case MirMeta.FALSE:
                    return ValueUtil.getBooleanConstant(false);
                case MirMeta.TRUE:
                    return ValueUtil.getBooleanConstant(true);
                case MirMeta.UNDEFINED:
                    return ValueUtil.getUndefinedConst();
                case MirMeta.NULL:
                    return ValueUtil.getNullConstant();
                default:
                    return ArkInstinct.getMeta(mirStmt)!;
            }
        }
        else if (mirStmt instanceof MirContext) {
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
        }
        else if (mirStmt instanceof MirRegex) {
            return new Constant(mirStmt.getRegExpString(), new ClassType(new ClassSignature("RegExp", this.getES2015FileSignature())));
        }
        else if (mirStmt instanceof MirInstinct) {
            return this.caseInstinct(mirStmt)!
        }
        else if (mirStmt instanceof MirStr) {
            return new Constant(mirStmt.value, StringType.getInstance());
        }
        else if (mirStmt instanceof MirNum) {
            return new Constant(mirStmt.value.toString(), NumberType.getInstance());
        }
        else if (mirStmt instanceof MirBigInt) {
            let methodSig = new MethodSignature(new ClassSignature(UNKNOWN_CLASS_NAME, new FileSignature(UNKNOWN_PROJECT_NAME, UNKNOWN_FILE_NAME)), new MethodSubSignature("BigInt", [], UnknownType.getInstance()));
            let expr = new ArkStaticInvokeExpr(methodSig, [new Constant(mirStmt.value.toString(), StringType.getInstance())]);
            return expr;
        }
        else if (mirStmt instanceof MirLexVar) {
            return this.getMethodBuilder().getOrInit(mirStmt);
        }
        else if (mirStmt instanceof MirVar) {
            return this.getMethodBuilder().getOrInit(mirStmt);
        }
        // else if (mirStmt instanceof MirArg) {
        //     Asserts.todo("MirArg");
        // }
        // else if (mirStmt instanceof MirLabel) {
        //     Asserts.todo("MirLabel");
        // }
        else if (mirStmt instanceof MirError) {
            let classSig = new ClassSignature("Error", new FileSignature(UNKNOWN_PROJECT_NAME, UNKNOWN_FILE_NAME));
            let classType = new ClassType(classSig);
            let errNew = new ArkNewExpr(classType);
            let errLocal = this.makeLocal(errNew);
            let errMsg = new Constant(mirStmt.name, StringType.getInstance())
            let invokeExpr = new ArkInstanceInvokeExpr(errLocal, new MethodSignature(classSig, new MethodSubSignature("constructor", [], classType)), [errMsg]);
            let invokeStmt = new ArkInvokeStmt(invokeExpr);
            this.arkBlockBuilder.push(invokeStmt);
            return errLocal;
        }
        else if (mirStmt instanceof MirUni) {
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
                    return this.creatLocal(`...${randLocal.getName()}`);
                }
                default: {
                    logger.error(`unsupported opcode ${MirUniOp[mirStmt.op()]}`)
                    return this.creatLocal(`$expr$${mirStmt.constructor.name}$${mirStmt.id()}`);
                }
            }
        }
        else if (mirStmt instanceof MirBin) {
            let op1 = this.expr(mirStmt.left());
            let op2 = this.expr(mirStmt.right());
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
                case MirBinOp.Delete:
                    // todo: if right is str
                    let methodSig = ArkInstinct.getMethodSignature(ArkInstinct.DYNAMIC_DELETE);
                    let args = [this.makeArg(mirStmt.left()), this.makeArg(mirStmt.right())];
                    return new ArkStaticInvokeExpr(methodSig, args);
                default:
                    logger.error(`unsupported opcode ${MirBinOp[mirStmt.op()]}`)
                    return this.creatLocal(`$expr$${mirStmt.constructor.name}$${mirStmt.id()}`);
            }
        }
        else if (mirStmt instanceof MirCall) {
            return this.caseCall(mirStmt);
        }
        else if (mirStmt instanceof MirGetSuper) {
            let super_ = this.getMethodBuilder().mirFunc.getOrInitCtx(MirContextSymbol.Super);
            let superLocal = this.getMethodBuilder().getOrInit(super_);
            let index = this.expr(mirStmt.key());
            return new ArkArrayRef(superLocal, index);
        }
        else if (mirStmt instanceof MirGet) {
            return this.caseGet(mirStmt);
        }
        else if (mirStmt instanceof MirObject) {
            /*
            * 1. create a anonymous class(genAnonymousClassName)
            * 2. create instInit method and constructor
            * 3. arkNewExpr
            * 4. arkInvokeStmt
            * 5. arkAssignStmt
            */
            return this.caseNewObject(mirStmt);
        }
        else if (mirStmt instanceof MirNew) {
            /*
            * 1. %0 = arkNewExpr(classType)
            * 2. arkInvokeStmt(%0.constructor)
            * 3. var = %0
            */
            return this.caseNew(mirStmt);
        }
        else if (mirStmt instanceof MirArray) {
            let exprs: Value[] = [];
            for (let item of mirStmt.items()) {
                exprs.push(this.expr(item));
            }
            let exprTypes: Set<Type> = new Set();
            for (let expr of exprs) {
                exprTypes.add(expr.getType());
            }
            let arrBaseType = AnyType.getInstance();
            if (exprTypes.size === 1) {
                arrBaseType = exprTypes.keys().next().value!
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
        else if (mirStmt instanceof MirAwait) {
            let expr = this.expr(mirStmt.promise());
            return new ArkAwaitExpr(expr);
        }
        // else if (mirStmt instanceof MirAccessor) {
        //     Asserts.unreachable("MirAccessor is removed in mir");
        // }
        return this.creatLocal(`$expr$${mirStmt.constructor.name}$${mirStmt.id()}`);
    }

    getNextTmpVarName(): string {
        return `$tmp${this.getMethodBuilder().getNextTmpVar()}`;
    }

    mirOp2UnaryOp(mirUniOp: MirUniOp): UnaryOperator | undefined {
        switch (mirUniOp) {
            case MirUniOp.Not:
                return UnaryOperator.LogicalNot;
            case MirUniOp.Neg:
                return UnaryOperator.Neg;
            default:
                logger.error(`unsupported opcode ${MirUniOp[mirUniOp]}`)
                return undefined;
        }
    }

    mirOp2ArkNormalBinOp(mirBinOp: MirBinOp): NormalBinaryOperator | undefined {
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
                return NormalBinaryOperator.Exponentiation
            default:
                logger.error(`unsupported opcode ${MirBinOp[mirBinOp]}`)
                return undefined;
        }
    }

    mirOp2RelationBinOp(mirBinOp: MirBinOp): RelationalBinaryOperator | undefined {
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
                logger.error(`unsupported opcode ${MirBinOp[mirBinOp]}`)
                return undefined;
        }
    }
}