import { ClassSignature, FieldSignature, FileSignature, MethodSignature, MethodSubSignature } from "../../model/arkir/ArkSignature";
import { Constant } from "../../model/arkir/base/Constant";
import { AbstractInvokeExpr, ArkConditionExpr, ArkInstanceInvokeExpr, ArkNormalBinopExpr, ArkUnopExpr, NormalBinaryOperator, RelationalBinaryOperator, UnaryOperator } from "../../model/arkir/base/Expr";
import { Local } from "../../model/arkir/base/Local";
import { ArkArrayRef, ArkInstanceFieldRef } from "../../model/arkir/base/Ref";
import { BooleanType, NumberType, StringType, UnknownType } from "../../model/arkir/base/Type";
import { Value } from "../../model/arkir/base/Value";
import { UNKNOWN_CLASS_NAME, UNKNOWN_FILE_NAME, UNKNOWN_METHOD_NAME, UNKNOWN_PROJECT_NAME } from "../../model/arkir/Const";
import { ArkAssignStmt, ArkIfStmt, ArkInvokeStmt, ArkReturnStmt, Stmt } from "../../model/arkir/base/Stmt";
import { MirAccessor, MirArg, MirBin, MirCall, MirCallThis, MirCond, MirCopy, MirDefClass, MirDefFunc, MirGet, MirGoto, MirInstinct, MirLabel, MirLexVar, MirMeta, MirNum, MirRet, MirSet, MirStmt, MirStr, MirVar } from "../../model/mir/Mir";
import { DebugAsserts } from "../../utils/DebugAsserts";
import { ArkBlockBuilder } from "./ArkBlockBuilder";
import { ArkClassBuilder } from "./ArkClassBuilder";
import { ArkFileBuilder } from "./ArkFileBuilder";
import { ArkMethodBuilder } from "./ArkMethodBuilder";
import Logger, { LOG_LEVEL, LOG_MODULE_TYPE } from '../../utils/logger';
import { ValueUtil } from "../../model/arkir/ValueUtil";
import { ArkInstinct } from "../../model/arkir/ArkInstinct";
import { MirBinOp, MirInstinctOp } from "../../model/mir/MirOp";
import { Asserts } from "../../utils/Asserts";

const logger = Logger.getLogger(LOG_MODULE_TYPE.ABC2ARKIR, 'ArkStmtBuilder');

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
        if (mirStmt instanceof MirCopy) {
            let source = mirStmt.from();
            let target = mirStmt.to();
            DebugAsserts.assert(target instanceof MirVar, "copy to must be MirVar");
            let left = this.getMethodBuilder().getOrInit(target as MirVar);
            let right = this.expr(source);
            return new ArkAssignStmt(left, right);
        }
        else if (mirStmt instanceof MirCall) {
            let expr = this.caseCall(mirStmt);
            return new ArkInvokeStmt(expr);
        }
        else if (mirStmt instanceof MirSet) {
            let base = this.makeLocal(this.expr(mirStmt.obj()));
            let fieldSig = new FieldSignature(this.caseField(mirStmt.key())!, new ClassSignature(UNKNOWN_CLASS_NAME, new FileSignature(UNKNOWN_PROJECT_NAME, UNKNOWN_FILE_NAME)), UnknownType.getInstance());
            let field = new ArkInstanceFieldRef(base, fieldSig);
            return new ArkAssignStmt(field, this.expr(mirStmt.value()));
        }
        else if (mirStmt instanceof MirGoto) {

        }
        else if (mirStmt instanceof MirRet) {
            return new ArkReturnStmt(this.expr(mirStmt.value()));
        }
        else if (mirStmt instanceof MirCond) {
            let cond = this.caseCond(mirStmt.cond());
            if (!cond) {
                let val = this.expr(mirStmt.cond());
                cond = new ArkConditionExpr(val, ValueUtil.getBooleanConstant(false), RelationalBinaryOperator.InEquality);
            }
            return new ArkIfStmt(cond!)
        }
        else {
            let mirValue = this.expr(mirStmt);
            let tmpVar = new Local(this.getNextTmpVarName());
            this.getMethodBuilder().setMirLocal(mirStmt, tmpVar);
            return new ArkAssignStmt(tmpVar, mirValue);
        }
        return null as any;
    }

    getMethodSignature(): MethodSignature {
        return new MethodSignature(new ClassSignature(UNKNOWN_CLASS_NAME, new FileSignature(UNKNOWN_PROJECT_NAME, UNKNOWN_FILE_NAME)), new MethodSubSignature(UNKNOWN_METHOD_NAME, [], UnknownType.getInstance()));
    }

    caseCond(cond: MirStmt): ArkConditionExpr | undefined {
        if (cond instanceof MirBin) {
            let op = this.mirOp2RelationOp(cond.op());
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

    caseField(key: MirStmt): string | undefined {
        if (key instanceof MirStr) {
            return key.value;
        }
        logger.warn("key not MirStr");
        return undefined;
    }

    caseArg(mirStmt: MirStmt): Local {
        let argExp = this.expr(mirStmt);
        if (argExp instanceof Local) {
            return argExp;
        }
        let local = this.creatLocal();
        this.arkBlockBuilder.push(new ArkAssignStmt(local, argExp));
        return local;
    }

    caseCall(mirCall: MirCall): AbstractInvokeExpr {
        let mirCaller = mirCall.caller();
        if (mirCaller instanceof MirGet) {
            let key = mirCaller.key();
            let obj = mirCaller.obj();
            if (key instanceof MirStr) {
                let caller = this.expr(obj);
                let localCaller = this.makeLocal(caller);
                let args = [];
                for (let arg of mirCall.args()) {
                    args.push(this.caseArg(arg));
                }
                let subSig = new MethodSubSignature(key.value, [], UnknownType.getInstance());
                let methodSig = new MethodSignature(new ClassSignature(UNKNOWN_CLASS_NAME, new FileSignature(UNKNOWN_PROJECT_NAME, UNKNOWN_FILE_NAME)), subSig);
                return new ArkInstanceInvokeExpr(localCaller, methodSig, args);
            }
        }
        let caller = this.expr(mirCall.caller());
        let localCaller = this.makeLocal(caller);
        let args = [];
        for (let arg of mirCall.args()) {
            args.push(this.caseArg(arg));
        }
        return new ArkInstanceInvokeExpr(localCaller, this.getMethodSignature(), args);
    }

    caseInstinct(mir: MirInstinct): Value {
        switch (mir.name) {
            case MirInstinctOp.IsFalse: {
                let arg = this.expr(mir.useAt(0));
                return new ArkUnopExpr(arg, UnaryOperator.LogicalNot);
            }
        }
        return Asserts.todo("key not instinct");
    }

    creatLocal(): Local {
        return new Local(this.getNextTmpVarName());;
    }

    makeLocal(caller: Value): Local {
        let localCaller;
        if (caller instanceof Local) {
            localCaller = caller;
        }
        else {
            localCaller = this.creatLocal();
            this.arkBlockBuilder.push(new ArkAssignStmt(localCaller, caller));
        }
        return localCaller;
    }

    expr(mirStmt: MirStmt): Value {
        if (mirStmt instanceof MirDefClass) {
            let fileBuilder = this.getFileBuilder();
            let builder = new ArkClassBuilder(fileBuilder, (mirStmt as MirDefClass).mirClass);
            fileBuilder.arkFile.addArkClass(builder.build());
        }
        else if (mirStmt instanceof MirDefFunc) {
            let fileBuilder = this.getFileBuilder();
            let builder = new ArkMethodBuilder(fileBuilder, (mirStmt as MirDefFunc).arkFunc);
            fileBuilder.arkFile.getDefaultClass().addMethod(builder.build());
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
                    return ArkInstinct.getValue(mirStmt)!;
            }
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
        else if (mirStmt instanceof MirArg) {

        }
        else if (mirStmt instanceof MirLexVar) {

        }
        else if (mirStmt instanceof MirVar) {
            return this.getMethodBuilder().getOrInit(mirStmt);
        }
        else if (mirStmt instanceof MirLabel) {

        }
        else if (mirStmt instanceof MirBin) {
            let op1 = this.expr(mirStmt.left());
            let op2 = this.expr(mirStmt.right());
            let normalOp = this.mirOp2ArkNormalOp(mirStmt.op());
            if (normalOp) {
                return new ArkNormalBinopExpr(op1, op2, normalOp);
            }
            let condOp = this.mirOp2RelationOp(mirStmt.op());
            if (condOp) {
                return new ArkConditionExpr(op1, op2, condOp);
            }

        }
        else if (mirStmt instanceof MirCall) {
            return this.caseCall(mirStmt);
        }
        else if (mirStmt instanceof MirCallThis) {

        }
        else if (mirStmt instanceof MirGet) {
            let base = this.makeLocal(this.expr(mirStmt.obj()))
            let index = this.expr(mirStmt.key());
            return new ArkArrayRef(base, index);
        }
        else if (mirStmt instanceof MirAccessor) {

        }
        return new Local(`$expr$${mirStmt.constructor.name}$${mirStmt.id()}`);
    }

    getNextTmpVarName(): string {
        return `$tmp${this.getMethodBuilder().getNextTmpVar()}`;
    }

    mirOp2ArkNormalOp(mirBinOp: MirBinOp): NormalBinaryOperator | undefined {
        switch (mirBinOp) {
            case MirBinOp.Add:
                return NormalBinaryOperator.Addition;
            case MirBinOp.Sub:
                return NormalBinaryOperator.Subtraction;
            default:
                logger.error(`unsupported opcode ${MirBinOp[mirBinOp]}`)
                return undefined;
        }
    }

    mirOp2RelationOp(mirBinOp: MirBinOp): RelationalBinaryOperator | undefined {
        switch (mirBinOp) {
            case MirBinOp.Eq:
                return RelationalBinaryOperator.Equality;
            case MirBinOp.NotEq:
                return RelationalBinaryOperator.InEquality;
            case MirBinOp.Less:
                return RelationalBinaryOperator.LessThan;
            case MirBinOp.Greater:
                return RelationalBinaryOperator.GreaterThan;
            default:
                logger.error(`unsupported opcode ${MirBinOp[mirBinOp]}`)
                return undefined;
        }
    }
}