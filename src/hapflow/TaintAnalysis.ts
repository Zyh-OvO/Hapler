import { Scene } from "../Scene";
import { ArkBody } from "../core/model/ArkBody";
import { DataflowProblem, FlowFunction } from "../core/dataflow/DataflowProblem"
import { Local } from "../core/base/Local"
import { Value } from "../core/base/Value"
import { ArkAssignStmt, ArkInvokeStmt, ArkReturnStmt, ArkThrowStmt, Stmt } from "../core/base/Stmt"
import { ArkMethod } from "../core/model/ArkMethod";
import { Constant } from "../core/base/Constant"
import { AbstractFieldRef, AbstractRef, ArkArrayRef, ArkInstanceFieldRef, ArkParameterRef, ArkStaticFieldRef, ClosureFieldRef } from "../core/base/Ref";
// import { DataflowSolver } from "../../src/core/dataflow/DataflowSolver"
import { AbstractInvokeExpr, ArkInstanceInvokeExpr, ArkPtrInvokeExpr, ArkStaticInvokeExpr } from "../core/base/Expr";
import { ArrayType, ClassType, FunctionType, LexicalEnvType, UnclearReferenceType, UndefinedType, VoidType } from "../core/base/Type";
import { FileSignature, MethodSignature } from "../core/model/ArkSignature";
import { NamespaceSignature } from "../core/model/ArkSignature";
import { ArkClass, ClassCategory } from "../core/model/ArkClass";
import { PointerAnalysis } from '../callgraph/pointerAnalysis/PointerAnalysis'
import { PointerAnalysisConfig } from '../callgraph/pointerAnalysis/PointerAnalysisConfig';
import * as fs from 'fs';
import { Source } from "./Source";
import { getPossibleRelatedNodes, INTERNAL_PARAMETER_SOURCE, INTERNAL_SINK_METHOD_toString, Json2ArkMethod, LocalEqual, localDeclaredInCfg, propagateFact, RefEqual, ValueEqual, getThisAssignStmt, classInheritsAbility, callSource, getRecallMethodInParam, Json2ArkMethod_LLM } from "./Util";
import { TaintFact } from "./TaintFact";
import { ANONYMOUS_CLASS_PREFIX, ANONYMOUS_METHOD_PREFIX, INSTANCE_INIT_METHOD_NAME } from "../core/common/Const";

import Logger, { LOG_MODULE_TYPE } from '../utils/logger';
import exp from "constants";
import { MultiRef } from "./MuiltiRef";
const logger = Logger.getLogger(LOG_MODULE_TYPE.ARKANALYZER, 'HapFlow');

export class TaintAnalysisChecker extends DataflowProblem<TaintFact> {
    private zeroValue: TaintFact;
    private entryPoint: Stmt;
    private entryMethod: ArkMethod;
    private scene: Scene;
    private sources: Map<string, Source> = new Map();
    private sinks: MethodSignature[] = [];
    private santizations: MethodSignature[] = [];
    private pointerAnalysis: PointerAnalysis | undefined;
    private detectOutcome: TaintFact[] = [];
    constructor(stmt: Stmt, method: ArkMethod, pta?: PointerAnalysis) {
        super();
        this.zeroValue = new TaintFact(new Constant('zeroValue', UndefinedType.getInstance()));
        this.entryPoint = stmt;
        this.entryMethod = method;
        this.scene = method.getDeclaringArkFile().getScene();
        this.pointerAnalysis = pta;
    }

    getEntryPoint(): Stmt {
        return this.entryPoint;
    }

    getEntryMethod(): ArkMethod {
        return this.entryMethod;
    }


    public callSink(expr: AbstractInvokeExpr): boolean {
        for (const sink of this.sinks) {
            const methodSignature = expr.getMethodSignature().toString()
            if (sink.toString() == methodSignature || INTERNAL_SINK_METHOD_toString.includes(methodSignature)) {
                return true;
            }
        }
        return false;
    }

    data2Sink(srcStmt: Stmt, dataFact: TaintFact): void {
        const callExpr = srcStmt.getInvokeExpr();
        const dataValue = dataFact.getValue();
        if (callExpr && this.callSink(callExpr)) {
            for (const param of callExpr.getArgs()) {
                if (ValueEqual(param, dataValue) || dataValue instanceof ArkInstanceFieldRef && param instanceof Local && LocalEqual(dataValue.getBase(), param)) {
                    dataFact.addPath(srcStmt);
                    // 引入指针分析后可能导致一个leak有多次告警，在这进行判断，依据为路径是否完全包含
                    const dataFactPaths = dataFact.getPath()
                    let newOutcome = true;
                    for (let i = 0; i < this.detectOutcome.length; i++) {
                        const outcomeValue = this.detectOutcome[i].getValue();
                        const outcomePath = this.detectOutcome[i].getPath();
                        if (ValueEqual(outcomeValue, dataFact.getValue()) && outcomePath[outcomePath.length - 1] == srcStmt) {
                            if (outcomePath.every(item => dataFactPaths.includes(item))) {
                                newOutcome = false;
                            } else if (dataFactPaths.every(item => outcomePath.includes(item))) {
                                this.detectOutcome[i] = dataFact;
                                newOutcome = false;
                            }
                        }
                    }
                    if (newOutcome) {
                        this.detectOutcome.push(dataFact);
                    }
                    console.log("source: " + dataFact);
                    console.log("sink: " + srcStmt.getOriginPositionInfo().toString() + ", " + srcStmt.toString());
                }
            }
        }
    }

    getNormalFlowFunction(srcStmt: Stmt, tgtStmt: Stmt): FlowFunction<TaintFact> {
        let checkerInstance: TaintAnalysisChecker = this;
        return new class implements FlowFunction<TaintFact> {
            getDataFacts(dataFact: TaintFact): Set<TaintFact> {
                const dataValue = dataFact.getValue();
                let ret: Set<TaintFact> = new Set();
                if (checkerInstance.getEntryPoint() == srcStmt && checkerInstance.getZeroValue() == dataFact) {
                    ret.add(checkerInstance.getZeroValue());
                    return ret;
                }
                if (!(srcStmt.getDef() && ValueEqual(srcStmt.getDef()!, dataFact.getValue()))) { //函数内定义的local，getdef能找到
                    // if (!(dataValue instanceof Local && dataValue.getName() == srcStmt.getDef()?.toString())){ //全局变量，getdef找不到
                        let santiza = false;
                        const expr = srcStmt.getInvokeExpr()
                        if (expr) {
                            const args = expr.getArgs();
                            if (args.includes(dataValue)) {
                                const methodSignature = expr.getMethodSignature();
                                for (const santi of checkerInstance.santizations) {
                                    if (santi == methodSignature) {
                                        santiza = true;
                                        break;
                                    }
                                }
                            }
                        }
                        // 临时变量在使用的语句后可以去掉
                        if (!santiza && !(dataValue instanceof Local && dataValue.toString()[0] == '%' && srcStmt.getUses().includes(dataValue) && dataValue.getUses().length == 1)) {
                            ret.add(dataFact);
                        }
                    // }
                }
                if (srcStmt instanceof ArkAssignStmt) {
                    let stmt: ArkAssignStmt = (srcStmt as ArkAssignStmt);
                    let assigned: Value = stmt.getLeftOp();
                    let rightOp: Value = stmt.getRightOp();
                    if (checkerInstance.getZeroValue() == dataFact) {
                        if (callSource(rightOp, checkerInstance.sources, checkerInstance.scene)) {
                            propagateFact(assigned, srcStmt, ret, dataFact);
                        }
                    } else if (dataValue instanceof ArkInstanceFieldRef && rightOp == dataValue.getBase()) {
                        const leftOp = srcStmt.getLeftOp();
                        if (leftOp instanceof Local) {
                            const field = new ArkInstanceFieldRef(leftOp, dataValue.getFieldSignature());
                            propagateFact(field, srcStmt, ret, dataFact);
                        } else if (leftOp instanceof ArkInstanceFieldRef) {
                            const field = new MultiRef(leftOp.getBase(), [leftOp.getFieldSignature(), dataValue.getFieldSignature()]);
                            propagateFact(field, srcStmt, ret, dataFact);
                        }
                    } else if (dataValue instanceof MultiRef) {
                        if (checkerInstance.pointerAnalysis) {
                            for (const v of getPossibleRelatedNodes(rightOp, checkerInstance.pointerAnalysis)) {
                                if (ValueEqual(dataValue, v)) {
                                    propagateFact(assigned, srcStmt, ret, dataFact);
                                    break;
                                }
                            }
                        }
                        if ((assigned instanceof Local || assigned instanceof ArkInstanceFieldRef) && rightOp instanceof ArkInstanceFieldRef && LocalEqual(rightOp.getBase(), dataValue.getBase()) && rightOp.getFieldSignature().toString() == dataValue.getFieldSignatures()[0].toString()) {
                            if (assigned instanceof Local && dataValue.getFieldSignatures().length == 2) {
                                const field = new ArkInstanceFieldRef(assigned, dataValue.getFieldSignatures()[1]);
                                propagateFact(field, srcStmt, ret, dataFact);
                            } else {
                                const fileds = [];
                                let base: Local;
                                if (assigned instanceof Local) {
                                    base = assigned;
                                } else {
                                    base = assigned.getBase();
                                    fileds.push(assigned.getFieldSignature());
                                }
                                for (let i = 1; i < dataValue.getFieldSignatures().length; i++) {
                                    fileds.push(dataValue.getFieldSignatures()[i]);
                                }
                                const m = new MultiRef(base, fileds);
                                propagateFact(m, srcStmt, ret, dataFact);
                            }
                        }
                    } else {
                        const uses: Value[] = [...rightOp.getUses()];
                        if (rightOp instanceof ClosureFieldRef) {
                            const closures = (rightOp.getBase().getType() as LexicalEnvType).getClosures();
                            for (const closure of closures) {
                                if (closure.getName() == rightOp.getFieldName()) {
                                    uses.push(closure);
                                    break;
                                }
                            }
                        }
                        uses.push(rightOp);
                        for (const use of uses) {
                            if (ValueEqual(use, dataFact.getValue())) {
                                propagateFact(assigned, srcStmt, ret, dataFact);
                                if (assigned instanceof ArkArrayRef) {
                                    propagateFact(assigned.getBase(), srcStmt, ret, dataFact);
                                }
                                
                                if (!checkerInstance.pointerAnalysis) {
                                    break;
                                }
                                // 在右操作数为污点时接入指针分析 
                                // 新方案：只传播本函数内的别名。在return时，若当前的fact有别名是调用函数的局部变量，就加上
                                // 如果涉及多维数组，要溯源到最顶级的数组，并将相关变量全部分析
                                try {
                                    const possibleRelatedNodes = getPossibleRelatedNodes(assigned, checkerInstance.pointerAnalysis);
                                    possibleRelatedNodes.forEach(v => {
                                        if (v instanceof Local && localDeclaredInCfg(v, srcStmt.getCfg()) 
                                            || (v instanceof ArkInstanceFieldRef || v instanceof ArkArrayRef || v instanceof MultiRef) && localDeclaredInCfg(v.getBase(), srcStmt.getCfg())
                                            || v instanceof ArkStaticFieldRef) {
                                                propagateFact(v, srcStmt, ret, dataFact);
                                            }
                                    });
                                } catch (err) {
                                    console.error(err);
                                }
                                break;
                            }
                        }
                    } 
                } else if (srcStmt.getInvokeExpr()) {
                    const invokeExpr = srcStmt.getInvokeExpr();
                    const source = callSource(invokeExpr!, checkerInstance.sources, checkerInstance.scene);
                    if (source && source.sourceType == 'ArgIn') {
                        propagateFact(invokeExpr!.getArgs()[source.sourceIndex], srcStmt, ret, dataFact);
                    }
                    // throw new Error()时可能携带污点，需要在Error类的constructor判断
                    // todo：Error类型还不够完善
                    if (invokeExpr instanceof ArkInstanceInvokeExpr && invokeExpr.getMethodSignature().getMethodSubSignature().getMethodName() == 'constructor' &&
                     invokeExpr.getBase().getType().toString().includes('Error')) {
                        propagateFact(invokeExpr.getBase(), srcStmt, ret, dataFact);
                     }
                } else if (srcStmt instanceof ArkThrowStmt && ValueEqual(srcStmt.getOp(), dataFact.getValue())) {
                    propagateFact(tgtStmt.getDef()!, srcStmt, ret, dataFact);
                }
                // Map.set, Set.add, Array.push
                if (srcStmt instanceof ArkInvokeStmt && srcStmt.getInvokeExpr() instanceof ArkInstanceInvokeExpr) {
                    const expr = srcStmt.getInvokeExpr() as ArkInstanceInvokeExpr
                    const base = expr.getBase();
                    const baseType = base.getType();
                    if (baseType.toString().includes('@internal/lib.es2015.collection.d.ts: Map') && expr.getMethodSignature().getMethodSubSignature().getMethodName() == 'set' && ValueEqual(expr.getArgs()[1], dataValue)
                      || baseType.toString().includes('@internal/lib.es2015.collection.d.ts: Set') && expr.getMethodSignature().getMethodSubSignature().getMethodName() == 'add' && ValueEqual(expr.getArgs()[0], dataValue)
                      || baseType instanceof ArrayType &&  expr.getMethodSignature().getMethodSubSignature().getMethodName() == 'push' && ValueEqual(expr.getArgs()[0], dataValue)
                    ) {
                        const taint = new TaintFact(base);
                        taint.addPath(srcStmt);
                        ret.add(taint);
                    }
                }
                // sink为api函数进normal flow
                checkerInstance.data2Sink(srcStmt, dataFact);
                return ret;
            }
        }
    }

    getCallFlowFunction(srcStmt: Stmt, method: ArkMethod): FlowFunction<TaintFact> {
        let checkerInstance: TaintAnalysisChecker = this;
        return new class implements FlowFunction<TaintFact> {
            getDataFacts(dataFact: TaintFact): Set<TaintFact> {
                const dataValue = dataFact.getValue();
                const ret: Set<TaintFact> = new Set();
                if (checkerInstance.getZeroValue() == dataFact) {
                    ret.add(checkerInstance.getZeroValue());
                    // 项目内部函数部分参数为source，例如want
                    // for (const param of method.getParameterInstances()) {
                    //     const type = param.getType();
                    //     if (type instanceof ClassType && INTERNAL_PARAMETER_SOURCE.includes(type.toString().replace('@etsSdk/api/', ''))) {
                    //         propagateFact(param, srcStmt, ret, dataFact);
                    //     }
                    // }

                    // callback形式的source
                    const source = callSource(srcStmt.getInvokeExpr()!, checkerInstance.sources, checkerInstance.scene);
                    if (source) {
                        const invokeExpr = srcStmt.getInvokeExpr()!;
                        if (source.sourceType == 'callback') {
                            const arg = invokeExpr.getArgs()[source.callbackIndex];
                            const methodSignature = (arg.getType() as FunctionType).getMethodSignature();
                            const callbackMethod = srcStmt.getCfg()?.getDeclaringMethod().getDeclaringArkClass().getMethod(methodSignature);
                            if (callbackMethod) {
                                propagateFact(callbackMethod.getParameterInstances()[source.sourceIndex + (method.getParameters()[0].getType() instanceof LexicalEnvType ? 1 : 0)], srcStmt, ret, dataFact);
                            }
                        } else if (source.sourceType == 'ArgIn') {
                            const param = method.getParameterInstances()[source.sourceIndex + (method.getParameters()[0].getType() instanceof LexicalEnvType ? 1 : 0)];
                            propagateFact(param, srcStmt, ret, dataFact);
                        }
                    }
                } else if (dataValue instanceof Local && dataValue.getDeclaringStmt()?.getCfg() != srcStmt.getCfg()) {
                    // 污点为全局变量
                    ret.add(dataFact);
                } else if (dataValue instanceof ArkStaticFieldRef) {
                    ret.add(dataFact);
                }  else if (method.getDeclaringArkClass().getCategory() == ClassCategory.OBJECT && (method.getName() == INSTANCE_INIT_METHOD_NAME || method.getName() == "constructor")) {
                    // 匿名类自动生成的constructor或instance_init，直接传播污点 
                    // todo: 闭包信息完善后删除
                    ret.add(dataFact);
                } else {
                    const callExpr = srcStmt.getInvokeExpr()!;
                    if (callExpr instanceof ArkInstanceInvokeExpr && (dataValue instanceof ArkInstanceFieldRef || dataValue instanceof MultiRef) && callExpr.getBase().getName() == dataValue.getBase().getName()) {
                        // base转this
                        const _this =getThisAssignStmt(method).getDef();
                        let ref;
                        if (dataValue instanceof ArkInstanceFieldRef) {
                            ref = new ArkInstanceFieldRef(_this as Local, dataValue.getFieldSignature());
                        } else {
                            ref = new MultiRef(_this as Local, dataValue.getFieldSignatures())
                        }
                        propagateFact(ref, srcStmt, ret, dataFact);
                    } else if (callExpr instanceof ArkStaticInvokeExpr && dataValue instanceof ArkStaticFieldRef && callExpr.getMethodSignature().getDeclaringClassSignature() == dataValue.getFieldSignature().getDeclaringSignature()) {
                        ret.add(dataFact);
                    }
                    // 如果method是参数中的匿名函数或者内部嵌套的函数，且闭包变量与dataFact一致，则原函数中的local和ref也继续传
                    if (method.getOuterMethod()) {
                        let closures: Local[] | undefined = undefined;
                        for (const stmt of method.getCfg()!.getStmts()) {
                            if (stmt instanceof ArkAssignStmt && stmt.getRightOp().getType() instanceof LexicalEnvType) {
                                closures = (stmt.getRightOp().getType() as LexicalEnvType).getClosures();
                                break;
                            }
                        }
                        if (closures) {
                            for (const cl of closures) {
                                if (cl == dataValue) {
                                    ret.add(dataFact);
                                    break;
                                }
                            }
                        }
                    }
                    // 若sink为自定义函数则会进call flow
                    for (const sink of checkerInstance.sinks) {
                        if (callExpr.getMethodSignature() == sink) {
                            for (const param of callExpr.getArgs()) {
                                if (ValueEqual(param, dataFact.getValue())) {
                                    dataFact.addPath(srcStmt);
                                    checkerInstance.detectOutcome.push(dataFact);
                                    console.log("source: " + dataFact);
                                    console.log("sink: " + srcStmt.getOriginPositionInfo().toString() + ", " + srcStmt.toString());
                                }
                            }
                        }
                    }
                }
                const callStmt = srcStmt as ArkInvokeStmt;
                if (method == getRecallMethodInParam(callStmt)) {
                    return ret;
                }
                const args = callStmt.getInvokeExpr().getArgs();
                // 如果清污函数不是api，没必要特殊处理，直接运行
                const stmts = [...method.getCfg()!.getBlocks()][0].getStmts();
                for (let i = 0; i < args.length; i++) {
                    if (dataValue instanceof ArkInstanceFieldRef && dataValue.getBase().getName() == args[i].toString()) {
                        const realParameter = stmts[i].getDef();
                        if (realParameter) {
                            const retRef = new ArkInstanceFieldRef(realParameter as Local, dataValue.getFieldSignature());
                            propagateFact(retRef, srcStmt, ret, dataFact);
                        }
                    } else if (dataValue instanceof Local && dataValue.toString() == args[i].toString()) {
                        propagateFact(method.getParameterInstances()[i + (method.getParameters()[0].getType() instanceof LexicalEnvType ? 1 : 0)], srcStmt, ret, dataFact);
                    }
                }
                // http等有回调参数的api也可能是sink
                checkerInstance.data2Sink(srcStmt, dataFact);
                return ret;
            }

        }
    }

    getExitToReturnFlowFunction(srcStmt: Stmt, tgtStmt: Stmt, callStmt: Stmt): FlowFunction<TaintFact> {
        let checkerInstance: TaintAnalysisChecker = this;
        return new class implements FlowFunction<TaintFact> {
            getDataFacts(dataFact: TaintFact): Set<TaintFact> {
                const dataValue = dataFact.getValue();
                let ret: Set<TaintFact> = new Set<TaintFact>();
                if (dataFact == checkerInstance.getZeroValue()) {
                    ret.add(checkerInstance.getZeroValue());
                } else {
                    if (dataValue instanceof Local && srcStmt.getCfg().getDeclaringMethod().getBody()?.getUsedGlobals()?.has(dataValue.getName())
                     || dataValue instanceof ArkInstanceFieldRef && srcStmt.getCfg().getDeclaringMethod().getBody()?.getUsedGlobals()?.has(dataValue.getBase().getName())) {
                        // 污点为全局变量或全局变量属性，目前的全局变量存在问题，declaringStmt指向了本函数内的第一次赋值
                        ret.add(dataFact);
                    } else if (dataValue instanceof ArkStaticFieldRef) {
                        ret.add(dataFact);
                    } else if (dataValue instanceof ArkInstanceFieldRef && dataValue.getBase().getName() == "this") {
                        // this转base。
                        const expr = callStmt.getInvokeExpr();
                        if (expr instanceof ArkInstanceInvokeExpr) {
                            const fieldRef = new ArkInstanceFieldRef(expr.getBase(), dataValue.getFieldSignature());
                            propagateFact(fieldRef, srcStmt, ret, dataFact);
                            if (checkerInstance.pointerAnalysis) {
                                getPossibleRelatedNodes(expr.getBase(), checkerInstance.pointerAnalysis).forEach(v => {
                                    if (v instanceof Local) {
                                        const field = new ArkInstanceFieldRef(v, dataValue.getFieldSignature());
                                        propagateFact(field, srcStmt, ret, dataFact);
                                    } else if (v instanceof ArkInstanceFieldRef) {
                                        const fieldSignatures = [v.getFieldSignature(), dataValue.getFieldSignature()];
                                        const mRef = new MultiRef(v.getBase(), fieldSignatures);
                                        propagateFact(mRef, srcStmt, ret, dataFact);
                                    } else if (v instanceof MultiRef) {
                                        const fieldSignatures = [...v.getFieldSignatures(), dataValue.getFieldSignature()];
                                        const mRef = new MultiRef(v.getBase(), fieldSignatures);
                                        propagateFact(mRef, srcStmt, ret, dataFact);
                                    }
                                });
                            }
                        } else if (expr instanceof ArkPtrInvokeExpr) {
                            const method = checkerInstance.scene.getMethod((expr.getFuncPtrLocal().getType() as FunctionType).getMethodSignature());
                            if (method?.getDeclaringArkClass() == callStmt.getCfg().getDeclaringMethod().getDeclaringArkClass()) {
                                ret.add(dataFact);
                            }
                        } else if (expr instanceof ArkStaticInvokeExpr && expr.getMethodSignature().getMethodSubSignature().getMethodName() == "super") {
                            // 由于底座super Expr缺陷，特殊处理
                            const thisStmt = getThisAssignStmt(callStmt.getCfg().getDeclaringMethod());
                            const fieldRef = new ArkInstanceFieldRef((thisStmt as ArkAssignStmt).getLeftOp() as Local, dataValue.getFieldSignature());
                            propagateFact(fieldRef, srcStmt, ret, dataFact);
                        }
                    } else if (dataValue instanceof MultiRef && dataValue.getBase().getName() == "this"){
                        // this转base。
                        const expr = callStmt.getInvokeExpr();
                        if (expr instanceof ArkInstanceInvokeExpr) {
                            const mRef = new MultiRef(expr.getBase(), dataValue.getFieldSignatures());
                            propagateFact(mRef, srcStmt, ret, dataFact);
                        }
                    } else {
                        // 如果local或者ref.base不是当前函数的局部变量，也传下去（例如箭头函数中的变量）
                        if (dataValue instanceof Local && !localDeclaredInCfg(dataValue, srcStmt.getCfg())) {
                            ret.add(dataFact);
                        } else if (dataValue instanceof ArkInstanceFieldRef && !localDeclaredInCfg(dataValue.getBase(), srcStmt.getCfg())) {
                            ret.add(dataFact);
                        }
                    }
                    if (checkerInstance.pointerAnalysis) {
                        try {
                            const possibleRelatedNodes = getPossibleRelatedNodes(dataValue, checkerInstance.pointerAnalysis);
                            possibleRelatedNodes.forEach(v => {
                                if (v instanceof Local && localDeclaredInCfg(v, callStmt.getCfg()) 
                                    || (v instanceof ArkInstanceFieldRef || v instanceof ArkArrayRef || v instanceof MultiRef) && localDeclaredInCfg(v.getBase(), callStmt.getCfg())
                                    || v instanceof ArkStaticFieldRef) {
                                        propagateFact(v, srcStmt, ret, dataFact);
                                    }
                            });
                        } catch (err) {
                            console.error(err);
                        }
                    }
                }
                if (!(callStmt instanceof ArkAssignStmt)) {
                    return ret;
                }
                if (srcStmt instanceof ArkReturnStmt) {
                    let ass: ArkAssignStmt = callStmt as ArkAssignStmt;
                    let leftOp: Value = ass.getLeftOp();
                    let retVal: Value = (srcStmt as ArkReturnStmt).getOp();
                    if (dataFact == checkerInstance.getZeroValue()) {
                        ret.add(checkerInstance.getZeroValue());
                        if (callSource(retVal, checkerInstance.sources, checkerInstance.scene) || callSource(ass.getRightOp(), checkerInstance.sources, checkerInstance.scene)) {
                            propagateFact(leftOp, srcStmt, ret, dataFact);
                        }
                    } else if (retVal == dataValue) {
                        propagateFact(leftOp, srcStmt, ret, dataFact);
                    }
                }
                return ret;
            }
        }
    }

    getCallToReturnFlowFunction(srcStmt: Stmt, tgtStmt: Stmt): FlowFunction<TaintFact> {
        let checkerInstance: TaintAnalysisChecker = this;
        return new class implements FlowFunction<TaintFact> {
            getDataFacts(dataFact: TaintFact): Set<TaintFact> {
                const dataValue = dataFact.getValue();
                const ret: Set<TaintFact> = new Set();
                if (checkerInstance.getZeroValue() == dataFact) {
                    ret.add(checkerInstance.getZeroValue());
                }
                const defValue = srcStmt.getDef();
                if (!(defValue && defValue == dataValue)) {
                    ret.add(dataFact);
                }
                return ret;
            }

        }
    }



    createZeroValue(): TaintFact {
        return this.zeroValue;
    }

    getZeroValue(): TaintFact {
        return this.zeroValue;
    }

    factEqual(d1: TaintFact, d2: TaintFact): boolean {
        let value1 = d1.getValue(), value2 = d2.getValue();
        return ValueEqual(value1, value2);
    }

    public addSinksFromJson(path: string) {
        const data = fs.readFileSync(path, 'utf-8');
        const objects = JSON.parse(data);
        for (const object of objects) {
            // const methodSignature = Json2ArkMethod(object.method, this.scene);
            // if (methodSignature) {
            //     this.sinks.push(methodSignature);
            // }
            const methodSignatures = Json2ArkMethod_LLM(object.module, object.api_name, this.scene);
            for (const ms of methodSignatures) {
                this.sinks.push(ms);
            }
        }
    }

    public addSourcesFromJson(path: string) {
        const data = fs.readFileSync(path, 'utf-8');
        const objects = JSON.parse(data)
        for (const object of objects) {
            // const methodSignature = Json2ArkMethod(object.method, this.scene);
            // if (methodSignature) {
            //     this.sources.set(methodSignature.toString(), new Source(methodSignature, object.sourceType, object.sourceIndex, object.callbackIndex))
            // }
            const methodSignatures = Json2ArkMethod_LLM(object.module, object.api_name, this.scene);
            let sourceType = 'return', sourceIndex = -1, callbackIndex = -1;
            for (const ms of methodSignatures) {
                if (ms.getType() instanceof VoidType) {
                    for (let i = 0; i < ms.getParamLength(); i++) {
                        const paramType = ms.getMethodSubSignature().getParameterTypes()[i];
                        if (paramType.getTypeString().includes('Want')) {
                            sourceType = 'ArgIn';
                            sourceIndex = i + 1;
                            break;
                        }
                        if (paramType.getTypeString().includes('AsyncCallback<')) {
                            sourceType = 'callback';
                            sourceIndex = 2;
                            callbackIndex = i + 1;
                            break;
                        }
                    }
                }
                this.sources.set(ms.toString(), new Source(ms, sourceType, sourceIndex.toString(), callbackIndex.toString()));
            }
        }
    }

    public addSantizationsFromJson(path: string) {
        const data = fs.readFileSync(path, 'utf-8');
        const objects = JSON.parse(data)
        for (const object of objects) {
            const method = Json2ArkMethod(object.method, this.scene);
            if (method) {
                this.santizations.push(method);
            }
        }
    }

    getSinks(): MethodSignature[] {
        return this.sinks;
    }

    getSources(): Map<string, Source> {
        return this.sources;
    }

    getOutcome(): TaintFact[] {
        return this.detectOutcome;
    }

}
