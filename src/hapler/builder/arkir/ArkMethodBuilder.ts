import { ArkInstanceInvokeExpr } from "../../../core/base/Expr";
import { Local } from "../../../core/base/Local";
import { ArkInstanceFieldRef, ArkParameterRef, ArkThisRef } from "../../../core/base/Ref";
import { ArkAssignStmt, ArkInvokeStmt, ArkReturnStmt, ArkReturnVoidStmt } from "../../../core/base/Stmt";
import { Trap } from "../../../core/base/Trap";
import { AnyType, ArrayType, ClassType, UnknownType } from "../../../core/base/Type";
import { Value } from "../../../core/base/Value";
import { INSTANCE_INIT_METHOD_NAME } from "../../../core/common/Const";
import { BasicBlock } from "../../../core/graph/BasicBlock";
import { Cfg } from "../../../core/graph/Cfg";
import { ModifierType } from "../../../core/model/ArkBaseModel";
import { ArkBody } from "../../../core/model/ArkBody";
import { ArkMethod } from "../../../core/model/ArkMethod";
import { MethodSignature, MethodSubSignature } from "../../../core/model/ArkSignature";
import { MethodParameter } from "../../../core/model/builder/ArkMethodBuilder";
import { ClassNames } from "../../model/mir/Consts";
import { MirContext, MirDefFunc, MirLexVar, MirStmt, MirVar } from "../../model/mir/Mir";
import { MirBlock } from "../../model/mir/MirBlock";
import { MirMethodType } from "../../model/mir/MirClass";
import { MirFunc } from "../../model/mir/MirFunc";
import { MirContextSymbol } from "../../model/mir/MirOp";
import { Asserts } from "../../utils/Asserts";
import { DebugAsserts } from "../../utils/DebugAsserts";
import { ArkBlockBuilder } from "./ArkBlockBuilder";
import { AbstractArkClassBuilder, ArkClassBuilder, ArkObjClassBuilder } from "./ArkClassBuilder";
import { ArkFileBuilder } from "./ArkFileBuilder";
import { ArkStmtBuilder } from "./ArkStmtBuilder";

type MirLocalType = MirVar | MirLexVar | MirContext;

export abstract class AbstractArkMethodBuilder {
    arkFileBuilder: ArkFileBuilder;
    arkClassBuilder?: AbstractArkClassBuilder;
    arkMethod: ArkMethod;

    // 一个MirVar只会对应一个Local（mir localnaming pass效果）
    protected mirVar2Local: Map<MirLocalType, Local> = new Map();
    // 一个Value只会对应一个Local，三地址码要求不是所有的value都可以作为参数
    protected value2Local: Map<Value, Local> = new Map();
    protected localSet: Set<Local> = new Set();
    protected tmpVarSum: number = 0;

    constructor(arkFileBuilder: ArkFileBuilder, isStatic: boolean, methodName: string, methodParas: MethodParameter[], arkClassBuilder?: AbstractArkClassBuilder) {
        this.arkFileBuilder = arkFileBuilder;
        this.arkClassBuilder = arkClassBuilder;
        this.arkMethod = new ArkMethod();
        // set declaring class
        arkClassBuilder ?
            this.arkMethod.setDeclaringArkClass(arkClassBuilder.arkClass) :
            this.arkMethod.setDeclaringArkClass(arkFileBuilder.getDefaultClass());
        // set method signature
        this.arkMethod.setImplementationSignature(new MethodSignature(
            this.getClassSignature(),
            new MethodSubSignature(
                methodName,
                methodParas,
                UnknownType.getInstance(),
                isStatic))
        );
        // set method modifiers
        if (isStatic) {
            this.arkMethod.setModifiers(ModifierType.STATIC);
        }
    }

    protected getClassSignature() {
        return this.arkClassBuilder?.arkClass.getSignature() ?? this.arkFileBuilder.getDefaultClass().getSignature();
    }

    abstract getOrInitCtx(ctxName: MirContextSymbol): MirContext;

    getOrInit(mirVar: MirLocalType): Local {
        if (!this.mirVar2Local.has(mirVar)) {
            let local = new Local(mirVar.name);
            this.addLocal(local);
            this.mirVar2Local.set(mirVar, local);
        }
        return this.mirVar2Local.get(mirVar)!;
    }

    getOrInitArkMethod(mirDefFunc: MirDefFunc): ArkMethod {
        let arkMethod = this.arkFileBuilder.mirDefFunc2ArkMethod.get(mirDefFunc);
        if (!arkMethod) {
            const builder = new ArkMethodBuilder(this.arkFileBuilder, mirDefFunc.mirFunc, false, this.arkClassBuilder);
            arkMethod = builder.build();

            const targetClass = this.arkClassBuilder
                ? this.arkClassBuilder.arkClass
                : this.arkFileBuilder.getDefaultClass();

            targetClass.addMethod(arkMethod);
            this.arkFileBuilder.mirDefFunc2ArkMethod.set(mirDefFunc, arkMethod);
        }
        return arkMethod;
    }

    setValueLocal(value: Value, local: Local) {
        if (this.value2Local.has(value)) {
            Asserts.unreachable("Value has been set local");
        }
        this.value2Local.set(value, local);
    }

    getNextTmpVar(): number {
        return this.tmpVarSum++;
    }

    addLocal(local: Local) {
        this.localSet.add(local);
    }
}

export class ArkMethodBuilder extends AbstractArkMethodBuilder {
    mirFunc: MirFunc;

    private mirBlock2ArkBlock: Map<MirBlock, BasicBlock> = new Map();

    constructor(arkFileBuilder: ArkFileBuilder, mirFunc: MirFunc, isStatic: boolean, arkClassBuilder?: AbstractArkClassBuilder, mirMethodType?: MirMethodType) {
        super(arkFileBuilder, isStatic, ArkMethodBuilder.buildMethodName(mirFunc, mirMethodType), ArkMethodBuilder.buildMethodParas(mirFunc), arkClassBuilder);
        this.mirFunc = mirFunc;
        this.arkMethod.setBody(new ArkBody(new Set(), new Cfg(), undefined, mirFunc.traps.length > 0 ? [] : undefined));
    }

    private static buildMethodName(mirFunc: MirFunc, mirMethodType?: MirMethodType): string {
        let methodName: string;
        if (mirFunc.name.includes('#')) {
            const parts = mirFunc.name.split('#');
            if (parts.length === 3 && parts[2] === '') {
                // 格式: com.example.kikakeyboard.entry.ets.model.KeyboardController.#15480595908312469483#
                methodName = `$AM${parts[1]}`;
            } else {
                // 格式: com.example.myapplication.entry.ets.case.class_complex.#3#hobbies
                methodName = parts[2];
            }
        } else {
            // 格式: com.example.kikakeyboard.entry.ets.model.KeyboardController.addLog
            methodName = mirFunc.name.split('.').pop() || mirFunc.name;
        }

        if (mirMethodType === MirMethodType.Getter) {
            methodName = `Get-${methodName}`;
        }
        if (mirMethodType === MirMethodType.Setter) {
            methodName = `Set-${methodName}`;
        }
        return methodName;
    }

    private static buildMethodParas(mirFunc: MirFunc): MethodParameter[] {
        let methodParas: MethodParameter[] = [];
        for (let i = 3; i < mirFunc.args.length; i++) {
            let arg = mirFunc.args[i];
            let para = new MethodParameter();
            if (arg instanceof MirVar) {
                para.setName(arg.name);
                para.setType(UnknownType.getInstance());
            } else if (arg instanceof MirContext && arg.symbol === MirContextSymbol.RestArgs) {
                para.setName(arg.name);
                para.setDotDotDotToken(true);
                para.setType(new ArrayType(AnyType.getInstance(), 1));
            } else {
                DebugAsserts.assert(false, "Unsupported arg type");
            }
            methodParas.push(para);
        }
        return methodParas;
    }

    getOrInitCtx(ctxName: MirContextSymbol): MirContext {
        return this.mirFunc.getOrInitCtx(ctxName);
    }

    build(): ArkMethod {
        for (let [index, block] of this.mirFunc.blocks.entries()) {
            let arkBlockBuilder = new ArkBlockBuilder(this, block);
            let arkBlock = arkBlockBuilder.build();
            arkBlock.setId(index);
            if (index === 0) {
                for (let i = 3; i < this.mirFunc.args.length; i++) {
                    let arg = this.mirFunc.args[i];
                    if (arg instanceof MirVar) {
                        let local = this.getOrInit(arg);
                        let argStmt = new ArkAssignStmt(local, new ArkParameterRef(i - 3, UnknownType.getInstance()));
                        local.setDeclaringStmt(argStmt);
                        arkBlock.addStmt(argStmt);
                    } else if (arg instanceof MirContext && arg.symbol === MirContextSymbol.RestArgs) {
                        // let restLocal = this.getOrInit(arg);
                        // let restArrayType = new ArrayType(AnyType.getInstance(), 1);
                        // restLocal.setType(restArrayType);
                        // let restStmt = new ArkAssignStmt(restLocal, new ArkThisRef(restArrayType));
                        // arkBlock.addHead(restStmt);
                    }
                }
                let local = this.getOrInit(this.getOrInitCtx(MirContextSymbol.This));
                let headThis = new ArkAssignStmt(local, new ArkThisRef(new ClassType(this.getClassSignature())));
                local.setDeclaringStmt(headThis);
                arkBlock.addStmt(headThis);
                this.arkMethod.getBody()?.getCfg().setStartingStmt(headThis);
            }
            this.mirBlock2ArkBlock.set(block, arkBlock);
            this.arkMethod.getBody()?.getCfg().addBlock(arkBlock);
        }
        this.buildCfg();
        this.buildTraps();
        for (let local of this.localSet) {
            this.arkMethod.getBody()?.addLocal(local.getName(), local);
        }
        return this.arkMethod;
    }

    private buildCfg() {
        for (let mirBlock of this.mirFunc.blocks) {
            let arkBlock = this.mirBlock2ArkBlock.get(mirBlock)!;
            for (let prev of mirBlock.prevs) {
                let preMirBlock = prev as MirBlock;
                arkBlock.addPredecessorBlock(this.mirBlock2ArkBlock.get(preMirBlock)!);
            }
            for (let next of mirBlock.nexts) {
                let nextMirBlock = next as MirBlock;
                arkBlock.addSuccessorBlock(this.mirBlock2ArkBlock.get(nextMirBlock)!);
            }
        }
        this.arkMethod.getBody()?.getCfg().setDeclaringMethod(this.arkMethod);
    }

    private buildTraps() {
        if (this.mirFunc.traps.length > 0) {
            let traps = this.arkMethod.getBody()!.getTraps()!;
            DebugAsserts.assert(traps !== undefined, "Traps should be initialized if there are traps in MirFunc");
            for (let mirTrap of this.mirFunc.traps) {
                let tryBlocks: BasicBlock[] = [];
                for (let tryBlock of mirTrap.tries) {
                    let arkTryBlock = this.mirBlock2ArkBlock.get(tryBlock);
                    DebugAsserts.assert(arkTryBlock !== undefined, "Ark block should be found for try block");
                    tryBlocks.push(arkTryBlock!);
                }
                let catchBlocks: BasicBlock[] = [];
                for (let catchBlock of mirTrap.catches) {
                    let arkCatchBlock = this.mirBlock2ArkBlock.get(catchBlock);
                    DebugAsserts.assert(arkCatchBlock !== undefined, "Ark block should be found for catch block");
                    catchBlocks.push(arkCatchBlock!);
                }
                let arkTrap = new Trap(tryBlocks, catchBlocks);
                traps.push(arkTrap);
            }
        }
    }
}

export class ArkInstInitMethodBuilder extends AbstractArkMethodBuilder {
    private mirContexts_: Map<MirContextSymbol, MirContext> = new Map();

    constructor(arkFileBuilder: ArkFileBuilder, isStatic: boolean, arkClassBuilder: AbstractArkClassBuilder, mirMethodType?: MirMethodType) {
        super(arkFileBuilder, isStatic, INSTANCE_INIT_METHOD_NAME, [], arkClassBuilder);
        this.arkMethod.setBody(new ArkBody(new Set(), new Cfg()));
    }

    getOrInitCtx(ctxName: MirContextSymbol): MirContext {
        if (!this.mirContexts_.has(ctxName)) {
            this.mirContexts_.set(ctxName, new MirContext(ctxName));
        }
        return this.mirContexts_.get(ctxName)!;
    }

    build(): ArkMethod {
        let blockBuilder = new ArkBlockBuilder(this);
        let stmtBuilder = new ArkStmtBuilder(blockBuilder);

        let block = blockBuilder.build();
        block.setId(0);

        // ThisAssignStmt
        DebugAsserts.assert(this.arkClassBuilder !== undefined, "ArkClassBuilder should be defined for ArkInstInitMethodBuilder");
        let classType = new ClassType(this.arkClassBuilder!.arkClass.getSignature());
        let thisLocal = stmtBuilder.createLocal("this");
        thisLocal.setType(classType);
        let thisRef = new ArkThisRef(classType);
        let thisAssignStmt = new ArkAssignStmt(thisLocal, thisRef);
        thisLocal.setDeclaringStmt(thisAssignStmt);
        block.addStmt(thisAssignStmt);
        this.arkMethod.getBody()!.getCfg().setStartingStmt(thisAssignStmt);

        // fields initialization
        DebugAsserts.assert(this.arkClassBuilder instanceof ArkObjClassBuilder, "ArkClassBuilder should be an instance of ArkObjClassBuilder for ArkInstInitMethodBuilder");
        let properties = (this.arkClassBuilder as ArkObjClassBuilder).mirObject.properties();
        for (let fieldSig of this.arkClassBuilder!.arkClass.getFields().map(f => f.getSignature())) {
            let leftOp = new ArkInstanceFieldRef(thisLocal, fieldSig);
            let stmt = new ArkAssignStmt(leftOp, stmtBuilder.expr(properties.get(fieldSig.getFieldName())!));
            block.addStmt(stmt);
        }

        // return statement
        let retStmt = new ArkReturnVoidStmt();
        block.addStmt(retStmt);

        this.arkMethod.getBody()!.getCfg().addBlock(block);
        this.arkMethod.getBody()!.getCfg().setDeclaringMethod(this.arkMethod);
        return this.arkMethod;
    }
}

export class ArkACConstructorBuilder extends AbstractArkMethodBuilder {
    private mirContexts_: Map<MirContextSymbol, MirContext> = new Map();

    constructor(arkFileBuilder: ArkFileBuilder, isStatic: boolean, arkClassBuilder: AbstractArkClassBuilder, mirMethodType?: MirMethodType) {
        super(arkFileBuilder, isStatic, ClassNames.CONSTRUCTOR, [], arkClassBuilder);
        this.arkMethod.setBody(new ArkBody(new Set(), new Cfg()));
    }

    getOrInitCtx(ctxName: MirContextSymbol): MirContext {
        if (!this.mirContexts_.has(ctxName)) {
            this.mirContexts_.set(ctxName, new MirContext(ctxName));
        }
        return this.mirContexts_.get(ctxName)!;
    }

    build(): ArkMethod {
        let blockBuilder = new ArkBlockBuilder(this);
        let stmtBuilder = new ArkStmtBuilder(blockBuilder);

        let block = blockBuilder.build();
        block.setId(0);

        // ThisAssignStmt
        DebugAsserts.assert(this.arkClassBuilder !== undefined, "ArkClassBuilder should be defined for ArkACConstructorBuilder");
        let classType = new ClassType(this.arkClassBuilder!.arkClass.getSignature());
        let thisLocal = stmtBuilder.createLocal("this");
        thisLocal.setType(classType);
        let thisRef = new ArkThisRef(classType);
        let thisStmt = new ArkAssignStmt(thisLocal, thisRef);
        thisLocal.setDeclaringStmt(thisStmt);
        block.addStmt(thisStmt);
        this.arkMethod.getBody()!.getCfg().setStartingStmt(thisStmt);

        // invoker instInit method
        let invokeExpr = new ArkInstanceInvokeExpr(thisLocal, new MethodSignature(this.arkClassBuilder!.arkClass.getSignature(), new MethodSubSignature(INSTANCE_INIT_METHOD_NAME, [], UnknownType.getInstance())), []);
        let invokeStmt = new ArkInvokeStmt(invokeExpr);
        block.addStmt(invokeStmt);

        // return statement
        let retStmt = new ArkReturnStmt(thisLocal);
        block.addStmt(retStmt);

        this.arkMethod.getBody()!.getCfg().addBlock(block);
        this.arkMethod.getBody()!.getCfg().setDeclaringMethod(this.arkMethod);
        return this.arkMethod;
    }
}