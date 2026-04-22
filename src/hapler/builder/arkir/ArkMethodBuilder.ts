import { AbstractInvokeExpr, ArkInstanceInvokeExpr, ArkPtrInvokeExpr } from '../../../core/base/Expr';
import { Local } from '../../../core/base/Local';
import {
    ArkInstanceFieldRef,
    ArkParameterRef,
    ArkStaticFieldRef,
    ArkThisRef,
    ClosureFieldRef,
    GlobalRef,
} from '../../../core/base/Ref';
import { ArkAssignStmt, ArkInvokeStmt, ArkReturnStmt, ArkReturnVoidStmt, Stmt } from '../../../core/base/Stmt';
import { Trap } from '../../../core/base/Trap';
import {
    AnyType,
    ArrayType,
    ClassType,
    ClosureType,
    FunctionType,
    LexicalEnvType,
    Type,
    UnknownType,
} from '../../../core/base/Type';
import { Value } from '../../../core/base/Value';
import {
    ANONYMOUS_METHOD_PREFIX,
    INSTANCE_INIT_METHOD_NAME,
    LEXICAL_ENV_NAME_PREFIX,
    NAME_DELIMITER,
    STATIC_INIT_METHOD_NAME,
} from '../../../core/common/Const';
import { BasicBlock } from '../../../core/graph/BasicBlock';
import { Cfg } from '../../../core/graph/Cfg';
import { ModifierType } from '../../../core/model/ArkBaseModel';
import { ArkBody } from '../../../core/model/ArkBody';
import { ArkMethod } from '../../../core/model/ArkMethod';
import {
    FieldSignature,
    MethodSignature,
    methodSignatureCompare,
    MethodSubSignature,
} from '../../../core/model/ArkSignature';
import { MethodParameter } from '../../../core/model/builder/ArkMethodBuilder';
import { ClassNames } from '../../model/mir/Consts';
import { MirContext, MirDefClass, MirDefFunc, MirGlobal, MirImportVar, MirLexVar, MirVar } from '../../model/mir/Mir';
import { MirBlock } from '../../model/mir/MirBlock';
import { MirMethodType } from '../../model/mir/MirClass';
import { MirFunc, MirFuncFlag } from '../../model/mir/MirFunc';
import { MirContextSymbol } from '../../model/mir/MirOp';
import { Asserts } from '../../utils/Asserts';
import { DebugAsserts } from '../../utils/DebugAsserts';
import { ArkBlockBuilder } from './ArkBlockBuilder';
import { AbstractArkClassBuilder, ArkClassBuilder, ArkObjClassBuilder } from './ArkClassBuilder';
import { ArkFileBuilder } from './ArkFileBuilder';
import { ArkStmtBuilder } from './ArkStmtBuilder';
import { ABC_STATIC_INIT_NAME } from '../../common/Const';
import { CONSTRUCTOR_NAME } from '../../../core/common/TSConst';
import Logger, { LOG_MODULE_TYPE } from '../../../utils/logger';

const logger = Logger.getLogger(LOG_MODULE_TYPE.HAPLER, 'ArkMethodBuilder');

type MirLocalType = MirVar | MirContext;

export abstract class AbstractArkMethodBuilder {
    arkFileBuilder: ArkFileBuilder;
    arkClassBuilder?: AbstractArkClassBuilder;
    arkMethod: ArkMethod;

    // 一个MirVar只会对应一个Local（mir localnaming pass效果）
    protected mirVar2Local: Map<MirLocalType, Local> = new Map();
    // 一个Value只会对应一个Local，三地址码要求不是所有的value都可以作为参数
    protected value2Local: Map<Value, Local> = new Map();
    protected locals: Map<string, Local> = new Map();
    protected usedGlobals: Map<string, GlobalRef> = new Map();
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
        const sign = new MethodSignature(
            this.getClassSignature(),
            new MethodSubSignature(
                methodName,
                methodParas,
                UnknownType.getInstance(),
                isStatic))
        this.arkMethod.setImplementationSignature(sign);
        this.arkMethod.setDeclareSignatures(sign);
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
        let arkMethod = this.arkFileBuilder.mirFunc2ArkMethod.get(mirDefFunc.mirFunc);
        if (!arkMethod) {
            const builder = new ArkMethodBuilder(this.arkFileBuilder, mirDefFunc.mirFunc, false, undefined, this.arkClassBuilder);
            arkMethod = builder.build();
        }
        return arkMethod;
    }

    setValueLocal(value: Value, local: Local) {
        if (this.value2Local.has(value)) {
            Asserts.unreachable('Value has been set local');
        }
        this.value2Local.set(value, local);
    }

    getNextTmpVar(): number {
        return this.tmpVarSum++;
    }

    addLocal(local: Local) {
        this.locals.set(local.getName(), local);
    }

    getLocal(name: string): Local | null {
        return this.locals.get(name) ?? null;
    }

    protected buildDefUseStmt() {
        const localSet = new Set<Local>(this.locals.values());
        this.arkMethod.getBody()?.getCfg().buildDefUseStmt(localSet);
    }
}

type ValueType = Local | GlobalRef;

export class ArkMethodBuilder extends AbstractArkMethodBuilder {
    private mirFunc_: MirFunc;
    private mirBlock2ArkBlock: Map<MirBlock, BasicBlock> = new Map();

    constructor(arkFileBuilder: ArkFileBuilder, mirFunc: MirFunc, isStatic: boolean, outerMethodName?: string, arkClassBuilder?: AbstractArkClassBuilder, mirMethodType?: MirMethodType) {
        super(arkFileBuilder, isStatic, ArkMethodBuilder.buildMethodName(mirFunc, mirMethodType, outerMethodName, arkClassBuilder), ArkMethodBuilder.buildMethodParas(mirFunc), arkClassBuilder);
        this.mirFunc_ = mirFunc;
        if (mirFunc.hasFlag(MirFuncFlag.Async)) {
            this.arkMethod.addModifier(ModifierType.ASYNC);
        }
        this.arkMethod.setBody(new ArkBody(new Set(), new Cfg(), undefined, mirFunc.traps.length > 0 ? [] : undefined));
        this.arkFileBuilder.mirFunc2ArkMethod.set(mirFunc, this.arkMethod);
    }

    private static buildMethodName(mirFunc: MirFunc, mirMethodType?: MirMethodType, outerMethodName?: string, arkClassBuilder?: AbstractArkClassBuilder): string {
        let methodName: string;
        if (mirFunc.name.includes('#')) {
            const parts = mirFunc.name.split('#');
            if (parts.length === 3 && parts[2] === '') {
                // 格式: com.example.kikakeyboard.entry.ets.model.KeyboardController.#15480595908312469483#
                if (arkClassBuilder) {
                    methodName = `${ANONYMOUS_METHOD_PREFIX}${arkClassBuilder.arkClass.getAnonymousMethodNumber()}`;
                } else {
                    methodName = `${ANONYMOUS_METHOD_PREFIX}${parts[1]}`;
                }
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
        if (mirMethodType === MirMethodType.Ctor) {
            methodName = CONSTRUCTOR_NAME;
        }
        if (methodName === ABC_STATIC_INIT_NAME) {
            methodName = STATIC_INIT_METHOD_NAME;
        }
        if (outerMethodName) {
            methodName = `${methodName}${NAME_DELIMITER}${outerMethodName}`;
        }
        return methodName;
    }

    private static buildMethodParas(mirFunc: MirFunc): MethodParameter[] {
        let methodParas: MethodParameter[] = [];
        for (let i = MirFunc.ParaStart; i < mirFunc.args.length; i++) {
            let arg = mirFunc.args[i];
            let para = new MethodParameter();
            if (arg instanceof MirVar) {
                para.setName(arg.name);
                para.setType(UnknownType.getInstance());
            } else if (arg instanceof MirContext && arg.symbol === MirContextSymbol.RestArgs) {
                para.setName(arg.name);
                para.setRestFlag(true);
                para.setType(new ArrayType(AnyType.getInstance(), 1));
            } else {
                Asserts.todo(`Unsupported arg type ${arg.constructor.name}`);
            }
            methodParas.push(para);
        }
        return methodParas;
    }

    getOrInit(mirVar: MirLocalType): Local {
        const existingLocal = this.mirVar2Local.get(mirVar);
        if (existingLocal) {
            return existingLocal;
        }

        const newLocal = new Local(mirVar.name);

        if ((mirVar instanceof MirLexVar || mirVar instanceof MirImportVar || mirVar instanceof MirGlobal) && this.mirFunc_.globals.has(mirVar)) {
            this.usedGlobals.set(mirVar.name, new GlobalRef(mirVar.name));
        }

        if (!(mirVar instanceof MirGlobal && this.mirFunc_.isEntry)) {
            this.addLocal(newLocal);
        }
        this.mirVar2Local.set(mirVar, newLocal);
        return newLocal;
    }

    getOrInitCtx(ctxName: MirContextSymbol): MirContext {
        return this.mirFunc_.getOrInitCtx(ctxName);
    }

    // incomplete method
    method(): ArkMethod {
        return this.arkMethod;
    }

    build(): ArkMethod {
        // build classes
        for (const cls of this.mirFunc_.classes) {
            this.buildClass(cls);
        }

        // build sub func
        for (const subFunc of this.mirFunc_.subFuncs) {
            this.buildSubFunc(subFunc);
        }
        this.buildBody();
        this.buildClosure();
        // set local variables
        for (const [name, local] of this.locals) {
            this.arkMethod.getBody()?.addLocal(name, local);
        }

        // set used globals
        if (this.usedGlobals.size > 0) {
            this.arkMethod.getBody()?.setUsedGlobals(this.usedGlobals);
        }

        this.submit();

        return this.arkMethod;
    }

    private buildBody(): void {
        for (let [index, block] of this.mirFunc_.blocks.entries()) {
            let arkBlockBuilder = new ArkBlockBuilder(this, block);
            if (index === 0) {
                let startingStmt: Stmt | undefined;

                // add AssignStmt for function's arguments from index 3
                this.mirFunc_.args.slice(3).forEach((arg, index) => {
                    const local = this.getOrInit(arg as MirLocalType);
                    let paramType: Type = UnknownType.getInstance();
                    if (arg instanceof MirContext && arg.symbol === MirContextSymbol.RestArgs) {
                        paramType = new ArrayType(AnyType.getInstance(), 1);
                        local.setType(paramType);
                    }
                    const tmp = arkBlockBuilder.assign(local, new ArkParameterRef(index, paramType));
                    startingStmt ??= tmp;
                });

                // add AssignStmt for function's this context
                const thisType = new ClassType(this.getClassSignature());
                const thisLocal = this.getOrInit(this.getOrInitCtx(MirContextSymbol.This));
                thisLocal.setType(thisType);
                const thisRhs = new ArkThisRef(thisType);
                const tmp = arkBlockBuilder.assign(thisLocal, thisRhs);
                startingStmt ??= tmp;

                this.arkMethod.getBody()?.getCfg().setStartingStmt(startingStmt!);
            }
            let arkBlock = arkBlockBuilder.build();
            arkBlock.setId(index);
            this.mirBlock2ArkBlock.set(block, arkBlock);
            this.arkMethod.getBody()?.getCfg().addBlock(arkBlock);
        }

        this.buildCfg();
        this.buildTraps();
        this.buildDefUseStmt();
    }

    private buildClass(defClass: MirDefClass) {
        const classBuilder = new ArkClassBuilder(this.arkFileBuilder, defClass);
        const arkClass = classBuilder.build();
        this.arkFileBuilder.arkFile.addArkClass(arkClass);
    }

    private buildSubFunc(subFunc: MirFunc) {
        let outerMethodName: string | undefined;
        if (!this.mirFunc_.isEntry) {
            outerMethodName = this.arkMethod.getName();
        }
        const builder = new ArkMethodBuilder(this.arkFileBuilder, subFunc, false, outerMethodName, this.arkClassBuilder);
        const arkMethod = builder.build();
        if (!this.mirFunc_.isEntry) {
            arkMethod.setOuterMethod(this.arkMethod);
        }
    }

    public submit(): void {
        const targetClass = this.arkClassBuilder
            ? this.arkClassBuilder.arkClass
            : this.arkFileBuilder.getDefaultClass();
        targetClass.addMethod(this.arkMethod);
    }

    private buildClosure() {
        this.reorganizeGlobalAndLocal();

        for (const cls of this.mirFunc_.classes) {
            this.handleClosure(cls.mirClass.ctor);
            for (const method of cls.mirClass.instMethods) {
                this.handleClosure(method.func);
            }
            for (const method of cls.mirClass.statMethods) {
                this.handleClosure(method.func);
            }
        }

        for (const subFunc of this.mirFunc_.subFuncs) {
            this.handleClosure(subFunc);
        }
    }

    private handleClosure(nested: MirFunc) {
        this.buildLexEnv(nested);
        this.updateNestedMethodUsedInOuter(nested);
    }

    private reorganizeGlobalAndLocal() {
        this.usedGlobals.forEach((value, key) => {
            const local = this.locals.get(key);
            if (local !== undefined) {
                value.addUsedStmts(local.getUsedStmts());
                this.locals.delete(key);
            }
        });
    }

    private buildLexEnv(nested: MirFunc) {
        const ancestors = this.findAncestors();
        const closureMirLexVars = this.findClosuresUsedInNested(ancestors, nested);

        const closureLocals: Local[] = [];
        for (const mirLexVar of closureMirLexVars) {
            const local = this.getOrInit(mirLexVar);
            closureLocals.push(local);
        }

        const nestedArkMethod = this.arkFileBuilder.mirFunc2ArkMethod.get(nested)!;
        DebugAsserts.assert(nestedArkMethod !== undefined, 'ArkMethod should be found for nested MirFunc');
        if (closureLocals.length > 0) {
            const lexEnv = new LexicalEnvType(nestedArkMethod.getSignature(), closureLocals);
            const lexEnvLocal = new Local(`${LEXICAL_ENV_NAME_PREFIX}${this.arkFileBuilder.getClosureCounter()}`, lexEnv);
            this.addLocal(lexEnvLocal);
            this.updateNestedMethodWithClosures(nestedArkMethod, lexEnvLocal);
        }
    }

    private findAncestors(): Set<MirFunc> {
        const ancestors: Set<MirFunc> = new Set();
        let current: MirFunc | undefined = this.mirFunc_;
        while (current) {
            ancestors.add(current);
            current = current.parent;
        }
        return ancestors;
    }

    private updateNestedMethodUsedInOuter(nested: MirFunc) {
        const nestedArkMethod = this.arkFileBuilder.mirFunc2ArkMethod.get(nested)!;
        DebugAsserts.assert(nestedArkMethod !== undefined, 'ArkMethod should be found for nested MirFunc');
        const visited = new Set<ValueType>();
        for (const local of this.locals.values()) {
            if (
                local.getType() instanceof LexicalEnvType &&
                methodSignatureCompare((local.getType() as LexicalEnvType).getNestedMethod(), nestedArkMethod.getSignature())
            ) {
                this.updateOuterMethodWithClosures(nestedArkMethod, local, visited);
                break;
            }
        }

        const nestedMethodName = nestedArkMethod.getName();
        const nestedMethodGlobal = this.usedGlobals.get(nestedMethodName);
        if (nestedMethodGlobal !== undefined && nestedMethodGlobal instanceof GlobalRef && nestedMethodGlobal.getRef() === null) {
            const fieldSignature = new FieldSignature(
                nestedMethodName,
                nestedArkMethod.getDeclaringArkClass().getSignature(),
                new FunctionType(nestedArkMethod.getSignature()),
            );
            nestedMethodGlobal.setRef(new ArkStaticFieldRef(fieldSignature));
        }
    }

    private updateOuterMethodWithClosures(nestedMethod: ArkMethod, lexEnvLocal: Local, visited: Set<ValueType>) {
        const nestedMethodName = nestedMethod.getName();

        const nestedMethodLocal = this.locals.get(nestedMethodName);
        if (nestedMethodLocal !== undefined) {
            this.updateLocalInfoWithClosures(nestedMethodLocal, nestedMethod, lexEnvLocal, visited);
        } else {
            const nestedMethodGlobal = this.usedGlobals.get(nestedMethodName);
            if (nestedMethodGlobal !== undefined) {
                this.updateGlobalInfoWithClosures(nestedMethodGlobal, nestedMethod, lexEnvLocal, visited);
            }
        }
    }

    private updateGlobalInfoWithClosures(globalRef: GlobalRef, nestedMethod: ArkMethod, lexEnvLocal: Local, visited: Set<ValueType>) {
        if (globalRef.getRef() !== null) {
            return;
        }
        const methodSignature = nestedMethod.getImplementationSignature()!;
        DebugAsserts.assert(methodSignature !== null, 'Method signature should not be null');

        const lexEnvType = lexEnvLocal.getType() as LexicalEnvType;
        DebugAsserts.assert(lexEnvType instanceof LexicalEnvType, 'LexicalEnvLocal should be of LexicalEnvType');

        const fieldSignature = new FieldSignature(
            methodSignature.getMethodSubSignature().getMethodName(),
            methodSignature.getDeclaringClassSignature(),
            new ClosureType(lexEnvType, methodSignature),
        );
        globalRef.setRef(new ArkStaticFieldRef(fieldSignature));
        this.updateAbstractInvokeExprWithClosures(globalRef, this.arkMethod.getSignature(), nestedMethod.getSignature(), lexEnvLocal, visited);
    }

    private updateLocalInfoWithClosures(local: Local, nestedMethod: ArkMethod, lexEnvLocal: Local, visited: Set<ValueType>) {
        const localType = local.getType();
        if (!(localType instanceof FunctionType)) {
            return;
        }

        const lexEnvType = lexEnvLocal.getType() as LexicalEnvType;
        DebugAsserts.assert(lexEnvType instanceof LexicalEnvType, 'LexicalEnvLocal should be of LexicalEnvType');

        const nestedMethodSignature = nestedMethod.getImplementationSignature();
        if (nestedMethodSignature !== null) {
            local.setType(new ClosureType(lexEnvType, nestedMethodSignature, localType.getRealGenericTypes()));
        } else {
            local.setType(new ClosureType(lexEnvType, localType.getMethodSignature(), localType.getRealGenericTypes()));
        }

        this.updateAbstractInvokeExprWithClosures(local, this.arkMethod.getSignature(), nestedMethod.getSignature(), lexEnvLocal, visited);
    }

    private updateAbstractInvokeExprWithClosures(
        value: Local | GlobalRef,
        outerMethodSignature: MethodSignature,
        nestedMethodSignature: MethodSignature,
        LexEnvLocal: Local,
        visited: Set<ValueType>,
    ): void {
        if (visited.has(value)) {
            return;
        }
        visited.add(value);
        for (const usedStmt of value.getUsedStmts()) {
            if (usedStmt instanceof ArkInvokeStmt) {
                this.updateSignatureAndArgsInArkInvokeExpr(usedStmt, nestedMethodSignature, LexEnvLocal);
            } else if (usedStmt instanceof ArkAssignStmt) {
                const rightOp = usedStmt.getRightOp();
                if (rightOp instanceof AbstractInvokeExpr) {
                    this.updateSignatureAndArgsInArkInvokeExpr(usedStmt, nestedMethodSignature, LexEnvLocal);
                }
                const leftOp = usedStmt.getLeftOp();
                if (leftOp instanceof Local) {
                    leftOp.setType(rightOp.getType());
                }
            } else if (usedStmt instanceof ArkReturnStmt) {
                outerMethodSignature.getMethodSubSignature().setReturnType(value.getType());
            }
            const defValue = usedStmt.getDef();
            if (defValue === null) {
                logger.info('no defValue');
                continue;
            }
            if ((defValue instanceof Local || defValue instanceof GlobalRef) && defValue.getType() instanceof FunctionType) {
                this.updateAbstractInvokeExprWithClosures(defValue, outerMethodSignature, nestedMethodSignature, LexEnvLocal, visited);
            }
        }
    }

    private updateSignatureAndArgsInArkInvokeExpr(stmt: ArkInvokeStmt | ArkAssignStmt, nestedSig: MethodSignature, lexEnvLocal: Local): void {
        let expr: AbstractInvokeExpr;
        if (stmt instanceof ArkInvokeStmt) {
            expr = stmt.getInvokeExpr();
        } else {
            const rightOp = stmt.getRightOp();
            if (!(rightOp instanceof AbstractInvokeExpr)) {
                return;
            }
            expr = rightOp;
        }
        const exprMethodName = expr.getMethodSignature().getMethodSubSignature().getMethodName();
        const nestedMethodName = nestedSig.getMethodSubSignature().getMethodName();
        if (exprMethodName === nestedMethodName || expr instanceof ArkPtrInvokeExpr) {
            expr.setMethodSignature(nestedSig);
            expr.getArgs().unshift(lexEnvLocal);
            lexEnvLocal.addUsedStmt(stmt);
            return;
        }
    }

    private findClosuresUsedInNested(ancestors: Set<MirFunc>, nested: MirFunc): Set<MirLexVar> {
        const result = new Set<MirLexVar>();

        for (const mirLexVar of nested.closures) {
            if (ancestors.has(mirLexVar.defFunc)) {
                result.add(mirLexVar);
            }
        }

        const accumulateFromFunc = (func: MirFunc) => {
            for (const lex of this.findClosuresUsedInNested(ancestors, func)) {
                result.add(lex);
            }
        };

        for (const cls of nested.classes) {
            accumulateFromFunc(cls.mirClass.ctor);
            for (const method of cls.mirClass.instMethods) {
                accumulateFromFunc(method.func);
            }
            for (const method of cls.mirClass.statMethods) {
                accumulateFromFunc(method.func);
            }
        }

        for (const subFunc of nested.subFuncs) {
            accumulateFromFunc(subFunc);
        }

        return result;
    }

    private updateNestedMethodWithClosures(nestedMethod: ArkMethod, lexEnvLocal: Local) {
        DebugAsserts.assert(lexEnvLocal.getType() instanceof LexicalEnvType, 'LexEnvLocal should be of LexicalEnvType');

        const nestedMethodSig = nestedMethod.getSignature();
        nestedMethod.setImplementationSignature(this.createNewSignatureWithClosures(nestedMethodSig, lexEnvLocal));

        this.addClosureParamsAssignStmts(nestedMethod, lexEnvLocal);
    }

    private createNewSignatureWithClosures(oldSig: MethodSignature, lexEnvLocal: Local): MethodSignature {
        const oldSubSig = oldSig.getMethodSubSignature();
        const params = oldSubSig.getParameters();
        const closuresParam = new MethodParameter();
        closuresParam.setName(lexEnvLocal.getName());
        closuresParam.setType(lexEnvLocal.getType());
        params.unshift(closuresParam);
        let newSubSig = new MethodSubSignature(oldSubSig.getMethodName(), params, oldSubSig.getReturnType(), oldSubSig.isStatic());
        return new MethodSignature(oldSig.getDeclaringClassSignature(), newSubSig);
    }

    private addClosureParamsAssignStmts(nestedMethod: ArkMethod, lexEnvLocal: Local) {
        const lexEnvType = lexEnvLocal.getType() as LexicalEnvType;
        DebugAsserts.assert(lexEnvType instanceof LexicalEnvType, 'LexEnvLocal should be of LexicalEnvType');

        const oldParaRefs = nestedMethod.getParameterRefs()!;
        DebugAsserts.assert(oldParaRefs !== null, 'Parameter refs should not be null');

        const body = nestedMethod.getBody()!;
        DebugAsserts.assert(body !== undefined, 'Body should not be undefined');

        const startingBlock = body.getCfg().getStartingBlock()!;
        DebugAsserts.assert(startingBlock !== undefined, 'Starting block should not be undefined');

        oldParaRefs.forEach(paraRef => {
            paraRef.setIndex(paraRef.getIndex() + 1);
        });

        const newStmts: Stmt[] = [];

        const lexEnvParaRef = new ArkParameterRef(0, lexEnvType);
        const lexEnvParaLocal = new Local(lexEnvLocal.getName(), lexEnvType);
        body.addLocal(lexEnvParaLocal.getName(), lexEnvParaLocal);
        let assignStmt = new ArkAssignStmt(lexEnvParaLocal, lexEnvParaRef);
        newStmts.push(assignStmt);
        assignStmt.setCfg(body.getCfg());
        lexEnvParaLocal.setDeclaringStmt(assignStmt);

        const closures = lexEnvType.getClosures();
        for (const closure of closures) {
            let local = body.getLocals().get(closure.getName());
            if (local === undefined) {
                local = new Local(closure.getName(), closure.getType());
                body.addLocal(local.getName(), local);
            } else {
                local.setType(closure.getType());
            }
            const closureFieldRef = new ClosureFieldRef(lexEnvLocal, closure.getName(), closure.getType());
            const assignStmt = new ArkAssignStmt(local, closureFieldRef);
            newStmts.push(assignStmt);
            assignStmt.setCfg(body.getCfg());
            local.setDeclaringStmt(assignStmt);
            lexEnvParaLocal.addUsedStmt(assignStmt);
        }

        startingBlock.addHead(newStmts);
    }

    private buildCfg() {
        for (let mirBlock of this.mirFunc_.blocks) {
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
        if (this.mirFunc_.traps.length > 0) {
            let traps = this.arkMethod.getBody()!.getTraps()!;
            DebugAsserts.assert(traps !== undefined, 'Traps should be initialized if there are traps in MirFunc');
            for (let mirTrap of this.mirFunc_.traps) {
                const tryBlocks = this.getArkBlocks(mirTrap.tries, 'try');
                const catchBlocks = this.getArkBlocks(mirTrap.catches, 'catch');
                let arkTrap = new Trap(tryBlocks, catchBlocks);
                traps.push(arkTrap);
                this.buildExceptionalEdgesForTrap(tryBlocks, catchBlocks);
            }
        }
    }

    private getArkBlocks(mirBlocks: MirBlock[], blockType: 'try' | 'catch'): BasicBlock[] {
        const arkBlocks: BasicBlock[] = [];
        for (const mirBlock of mirBlocks) {
            const arkBlock = this.mirBlock2ArkBlock.get(mirBlock);
            DebugAsserts.assert(arkBlock !== undefined, `Ark block should be found for ${blockType} block`);
            arkBlocks.push(arkBlock!);
        }
        return arkBlocks;
    }

    private buildExceptionalEdgesForTrap(tryBlocks: BasicBlock[], catchBlocks: BasicBlock[]): void {
        if (tryBlocks.length === 0 || catchBlocks.length === 0) {
            return;
        }

        const catchEntry = catchBlocks[0];
        for (const tryTailBlock of this.getTrapTailBlocks(tryBlocks)) {
            this.linkExceptionalBasicBlock(tryTailBlock, catchEntry);
        }
    }

    private getTrapTailBlocks(trapBlocks: BasicBlock[]): BasicBlock[] {
        const trapBlockSet = new Set(trapBlocks);
        return trapBlocks.filter((block) => {
            const successors = block.getSuccessors();
            return successors.length === 0 || successors.some((successor) => !trapBlockSet.has(successor));
        });
    }

    private linkExceptionalBasicBlock(predecessor: BasicBlock, exceptionalSuccessor: BasicBlock): void {
        if (!predecessor.getExceptionalSuccessorBlocks()?.includes(exceptionalSuccessor)) {
            predecessor.addExceptionalSuccessorBlock(exceptionalSuccessor);
        }
        if (!exceptionalSuccessor.getExceptionalPredecessorBlocks()?.includes(predecessor)) {
            exceptionalSuccessor.addExceptionalPredecessorBlock(predecessor);
        }
    }
}

export class ArkInstInitMethodBuilder extends AbstractArkMethodBuilder {
    private mirContexts_: Map<MirContextSymbol, MirContext> = new Map();

    constructor(arkFileBuilder: ArkFileBuilder, isStatic: boolean, arkClassBuilder: AbstractArkClassBuilder, mirMethodType?: MirMethodType) {
        super(arkFileBuilder, isStatic, INSTANCE_INIT_METHOD_NAME, [], arkClassBuilder);
        this.arkMethod.setIsGeneratedFlag(true);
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

        // ThisAssignStmt
        DebugAsserts.assert(this.arkClassBuilder !== undefined, 'ArkClassBuilder should be defined for ArkInstInitMethodBuilder');
        let classType = new ClassType(this.arkClassBuilder!.arkClass.getSignature());
        let thisLocal = stmtBuilder.createLocal('this');
        thisLocal.setType(classType);
        let thisRef = new ArkThisRef(classType);
        let thisAssignStmt = new ArkAssignStmt(thisLocal, thisRef);
        this.arkMethod.getBody()?.addLocal('this', thisLocal);
        thisLocal.setDeclaringStmt(thisAssignStmt);
        blockBuilder.push(thisAssignStmt);
        const cfg = this.arkMethod.getBody()!.getCfg();
        DebugAsserts.assert(cfg !== undefined, 'CFG should not be undefined');
        cfg.setStartingStmt(thisAssignStmt);

        // fields initialization
        DebugAsserts.assert(this.arkClassBuilder instanceof ArkObjClassBuilder, 'ArkClassBuilder should be an instance of ArkObjClassBuilder for ArkInstInitMethodBuilder');
        let properties = (this.arkClassBuilder as ArkObjClassBuilder).mirObject.properties();

        let keys: Map<string, Local> = new Map();
        // init local
        Array.from(properties.keys()).forEach((k, i) => {
            let name: Local = new Local(k);
            blockBuilder.assign(name, new ArkParameterRef(i, UnknownType.getInstance()));
            keys.set(k, name);
            this.arkMethod.getBody()?.addLocal(k, name);
        });

        for (let fieldSig of this.arkClassBuilder!.arkClass.getFields().map(f => f.getSignature())) {
            let leftOp = new ArkInstanceFieldRef(thisLocal, fieldSig);
            let stmt = new ArkAssignStmt(leftOp, keys.get(fieldSig.getFieldName())!);
            blockBuilder.push(stmt);
        }

        // return statement
        let retStmt = new ArkReturnVoidStmt();
        blockBuilder.push(retStmt);

        let block = blockBuilder.build();
        block.setId(0);
        this.arkMethod.getBody()!.getCfg().addBlock(block);
        this.arkMethod.getBody()!.getCfg().setDeclaringMethod(this.arkMethod);
        this.buildDefUseStmt();
        return this.arkMethod;
    }
}

export class ArkACConstructorBuilder extends AbstractArkMethodBuilder {
    private mirContexts_: Map<MirContextSymbol, MirContext> = new Map();

    constructor(arkFileBuilder: ArkFileBuilder, isStatic: boolean, arkClassBuilder: AbstractArkClassBuilder, mirMethodType?: MirMethodType) {
        super(arkFileBuilder, isStatic, ClassNames.CONSTRUCTOR, [], arkClassBuilder);
        this.arkMethod.setIsGeneratedFlag(true);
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
        DebugAsserts.assert(this.arkClassBuilder !== undefined, 'ArkClassBuilder should be defined for ArkACConstructorBuilder');
        let classType = new ClassType(this.arkClassBuilder!.arkClass.getSignature());
        let thisLocal = stmtBuilder.createLocal('this');
        thisLocal.setType(classType);
        let thisRef = new ArkThisRef(classType);
        let thisStmt = new ArkAssignStmt(thisLocal, thisRef);
        thisLocal.setDeclaringStmt(thisStmt);
        block.addStmt(thisStmt);
        // fields forward
        DebugAsserts.assert(this.arkClassBuilder instanceof ArkObjClassBuilder, 'arkClassBuilder must be ArkObjClassBuilder');
        let properties = (this.arkClassBuilder as ArkObjClassBuilder).mirObject.properties();

        let keys: Map<string, Local> = new Map();
        // init local
        Array.from(properties.keys()).forEach((k, i) => {
            let name: Local = new Local(k);
            blockBuilder.assign(name, new ArkParameterRef(i, UnknownType.getInstance()));
            keys.set(k, name);
            this.arkMethod.getBody()?.addLocal(k, name);
        });

        const cfg = this.arkMethod.getBody()!.getCfg();
        DebugAsserts.assert(cfg !== undefined, 'CFG should not be undefined');
        thisStmt.setCfg(cfg);
        cfg.setStartingStmt(thisStmt);

        // invoker instInit method
        let invokeExpr = new ArkInstanceInvokeExpr(
            thisLocal,
            new MethodSignature(
                this.arkClassBuilder!.arkClass.getSignature(),
                new MethodSubSignature(INSTANCE_INIT_METHOD_NAME, [], UnknownType.getInstance()),
            ),
            [...keys.values()],
        );
        let invokeStmt = new ArkInvokeStmt(invokeExpr);
        block.addStmt(invokeStmt);
        invokeStmt.setCfg(cfg);

        // return statement
        let retStmt = new ArkReturnStmt(thisLocal);
        block.addStmt(retStmt);
        retStmt.setCfg(cfg);

        this.arkMethod.getBody()!.getCfg().addBlock(block);
        this.arkMethod.getBody()!.getCfg().setDeclaringMethod(this.arkMethod);

        this.buildDefUseStmt();
        return this.arkMethod;
    }
}
