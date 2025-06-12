/*
 * Copyright (c) 2024 Huawei Device Co., Ltd.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import { Scene } from '../../src/Scene';
import { AbstractInvokeExpr, ArkPtrInvokeExpr } from '../../src/core/base/Expr';
import { ArkInvokeStmt, ArkReturnStmt, ArkReturnVoidStmt, ArkThrowStmt, Stmt } from '../../src/core/base/Stmt';
import { ArkMethod } from '../../src/core/model/ArkMethod';
import { DataflowProblem, FlowFunction } from '../../src/core/dataflow/DataflowProblem';
import { PathEdge, PathEdgePoint } from '../../src/core/dataflow/Edge';
import { BasicBlock } from '../../src/core/graph/BasicBlock';
import { addCfg2Stmt } from '../../src/utils/entryMethodUtils';
import { getPossibleRelatedNodes, getRecallMethodInParam, getThisAssignStmt, ValueEqual } from './Util';
import { CallGraph } from '../../src/callgraph/model/CallGraph';
import { ClassHierarchyAnalysis } from '../../src/callgraph/algorithm/ClassHierarchyAnalysis';
import { RapidTypeAnalysis } from '../../src/callgraph/algorithm/RapidTypeAnalysis';
import Logger, { LOG_MODULE_TYPE } from '../../src/utils/logger';
import { TaintFact } from './TaintFact';
import { Local } from '../../src/core/base/Local';
import { ArkInstanceFieldRef } from '../../src/core/base/Ref';
import { FunctionType } from '../../src/core/base/Type';
import { PointerAnalysis } from '../../src/callgraph/pointerAnalysis/PointerAnalysis';
const logger = Logger.getLogger(LOG_MODULE_TYPE.ARKANALYZER, 'HapFlow');

/*
this program is roughly an implementation of the paper: Practical Extensions to the IFDS Algorithm.
compare to the original ifds paper : Precise Interprocedural Dataflow Analysis via Graph ReaCGbility,
it have several improvments:
1. construct supergraph on demand(implement in this program);
2. use endSummary and incoming tables to speed up the program(implement in this program)
*/
type CallToReturnCacheEdge<D> = PathEdge<D>;


export abstract class DataflowSolver<D extends object> {

    protected problem: DataflowProblem<D>;
    protected workList: Array<PathEdge<D>>;
    protected pathEdgeSet: Set<PathEdge<D>>;
    protected zeroFact: D;
    protected inComing: Map<PathEdgePoint<D>, Set<PathEdgePoint<D>>>;
    protected endSummary: Map<PathEdgePoint<D>, Set<PathEdgePoint<D>>>;
    protected summaryEdge: Set<CallToReturnCacheEdge<D>>;
    protected scene: Scene;
    protected CG!: ClassHierarchyAnalysis | RapidTypeAnalysis;
    protected stmtNexts: Map<Stmt, Set<Stmt>>;
    protected laterEdges: Set<PathEdge<D>> = new Set();
    protected pointerAnalysis: PointerAnalysis | undefined;

    constructor(problem: DataflowProblem<D>, scene: Scene, pta?: PointerAnalysis) {
        this.problem = problem;
        this.scene = scene;
        this.pointerAnalysis = pta;
        this.zeroFact = problem.createZeroValue();
        this.workList = new Array<PathEdge<D>>();
        this.pathEdgeSet = new Set<PathEdge<D>>();
        this.inComing = new Map<PathEdgePoint<D>, Set<PathEdgePoint<D>>>();
        this.endSummary = new Map<PathEdgePoint<D>, Set<PathEdgePoint<D>>>();
        this.summaryEdge = new Set<CallToReturnCacheEdge<D>>();
        this.stmtNexts = new Map();
    }

    public solve() {
        this.init();
        this.doSolve();
    }

    protected computeResult(stmt: Stmt, d: D): boolean {
        for (let pathEdge of this.pathEdgeSet) {
            if (pathEdge.edgeEnd.node == stmt && pathEdge.edgeEnd.fact == d) {
                return true;
            }
        }
        return false;
    }

    protected getChildren(stmt: Stmt): Stmt[] {
        return Array.from(this.stmtNexts.get(stmt) || []);
    }

    protected init() {
        let edgePoint: PathEdgePoint<D> = new PathEdgePoint<D>(this.problem.getEntryPoint(), this.zeroFact);
        let edge: PathEdge<D> = new PathEdge<D>(edgePoint, edgePoint);
        this.workList.push(edge);
        this.pathEdgeSet.add(edge);

        // build CG
        let cg = new CallGraph(this.scene)
        // RTA
        let dummyMainMethodNode = cg.getCallGraphNodeByMethod(this.problem.getEntryMethod().getSignature())
        cg.setEntries([dummyMainMethodNode.getID()]);
        this.CG = new RapidTypeAnalysis(this.scene, cg);
        this.CG.start(false);
        // CHA
        // this.CG = new ClassHierarchyAnalysis(this.scene, cg)

        this.buildStmtMapInClass();
        this.setCfg4AllStmt();
        return;
    }

    protected buildStmtMapInClass() {
        const methods = this.scene.getMethods();
        methods.push(this.problem.getEntryMethod());
        for (const method of methods) {
            const cfg = method.getCfg();
            const blocks: BasicBlock[] = [];
            if (cfg) {
                blocks.push(...cfg.getBlocks());
            }
            for (const block of blocks) {
                this.buildStmtMapInBlock(block);
            }
        }
    }

    protected addStmtNext4ExceptionalSuccessorBlocks(block: BasicBlock, stmt: Stmt, set: Set<Stmt>) {
        const exceptionalSuccessorBlocks = block.getExceptionalSuccessorBlocks();
        if (exceptionalSuccessorBlocks && exceptionalSuccessorBlocks.length > 0) {
            for (const successor of exceptionalSuccessorBlocks) {
                set.add(successor.getStmts()[0]);
            }
        }
        this.stmtNexts.set(stmt, set);
    }

    protected buildStmtMapInBlock(block: BasicBlock): void {
        const stmts = block.getStmts();
        for (let stmtIndex = 0; stmtIndex < stmts.length; stmtIndex++) {
            const stmt = stmts[stmtIndex];
            if (stmt instanceof ArkThrowStmt) {
                const set: Set<Stmt> = new Set();
                this.addStmtNext4ExceptionalSuccessorBlocks(block, stmt, set);
            }
            else if (stmtIndex !== stmts.length - 1) {
                this.stmtNexts.set(stmt, new Set([stmts[stmtIndex + 1]]));
            } else {
                const set: Set<Stmt> = new Set();
                for (const successor of block.getSuccessors()) {
                    set.add(successor.getStmts()[0]);
                }
                this.addStmtNext4ExceptionalSuccessorBlocks(block, stmt, set);
            }
        }
    }

    protected setCfg4AllStmt() {
        for (const cls of this.scene.getClasses()) {
            for (const mtd of cls.getMethods(true)) {
                addCfg2Stmt(mtd);
            }
        }
    }

    protected getCallees(invokeStmt: ArkInvokeStmt): Set<ArkMethod> {
        let callees: Set<ArkMethod> = new Set();
        const invokeExpr = invokeStmt.getInvokeExpr();
        if (invokeExpr instanceof ArkPtrInvokeExpr) {
            const method = this.scene.getMethod((invokeExpr.getFuncPtrLocal().getType() as FunctionType).getMethodSignature());
            if (method && method.getCfg()) {
                callees = new Set([method!]);
            } else if (this.pointerAnalysis) {
                const possibleRelatedNodes = getPossibleRelatedNodes(invokeExpr.getFuncPtrLocal(), this.pointerAnalysis);
                possibleRelatedNodes.forEach(value => {
                    if (value instanceof Local && value.getType() instanceof FunctionType) {
                        const methodSignature = (value.getType() as FunctionType).getMethodSignature();
                        const method = this.scene.getMethod(methodSignature);
                        if (method && method.getCfg()) {
                            callees.add(method);
                        }
                    }
                })
            }
        } else if (invokeExpr.getMethodSignature().getMethodSubSignature().getMethodName() == "super") {
            // 由于底座super Expr缺陷，特殊处理
            let superM: ArkMethod | null;
            const superC = invokeStmt.getCfg().getDeclaringMethod().getDeclaringArkClass().getSuperClass();
            if (superC) {
                superM = superC.getMethodWithName("constructor");
                if (superM) {
                    callees.add(superM);
                }
            }
        } else {
            const invokeMethodFileSignature = invokeExpr.getMethodSignature().getDeclaringClassSignature().getDeclaringFileSignature();
            if (this.scene.getFile(invokeMethodFileSignature) && !this.scene.hasSdkFile(invokeMethodFileSignature)) {
                callees = this.getAllCalleeMethodsFromCG(invokeStmt);
            } else {
                callees = new Set([getRecallMethodInParam(invokeStmt)!]);
            }
        }
        return callees;
    }

    protected getAllCalleeMethodsFromCG(callNode: ArkInvokeStmt): Set<ArkMethod> {
        const callSites = this.CG.resolveCall(
            this.CG.getCallGraph().getCallGraphNodeByMethod(this.problem.getEntryMethod().getSignature()).getID(), callNode);
        const methods: Set<ArkMethod> = new Set();
        for (const callSite of callSites) {
            const method = this.scene.getMethod(this.CG.getCallGraph().getMethodByFuncID(callSite.calleeFuncID)!);
            if (method) {
                methods.add(method);
            }
        }
        return methods;
    }

    protected getReturnSiteOfCall(call: Stmt): Stmt {
        return [...this.stmtNexts.get(call)!][0];
    }

    protected getStartStmt(call: Stmt): Stmt {
        return getThisAssignStmt(call.getCfg().getDeclaringMethod());
    }

    protected pathEdgeSetHasEdge(edge: PathEdge<D>) {
        for (const path of this.pathEdgeSet) {
            if (path.edgeEnd.node == edge.edgeEnd.node && this.problem.factEqual(path.edgeEnd.fact, edge.edgeEnd.fact) &&
                path.edgeStart.node == edge.edgeStart.node && this.problem.factEqual(path.edgeStart.fact, edge.edgeStart.fact)) {
                return true;
            }
        }
        return false;
    }

    protected propagate(edge: PathEdge<D>) {
        if (!this.pathEdgeSetHasEdge(edge)) {
            let index = this.workList.length;
            for (let i = 0; i < this.workList.length; i++) {
                if (this.laterEdges.has(this.workList[i])) {
                    index = i;
                    break;
                }
            }
            this.workList.splice(index, 0, edge);
            this.pathEdgeSet.add(edge);
        }
    }

    // 如果没有传入的函数，直接找所有调用的函数
    protected processExitNode(edge: PathEdge<D>) {
        let startEdgePoint: PathEdgePoint<D> = edge.edgeStart;
        let exitEdgePoint: PathEdgePoint<D> = edge.edgeEnd;
        const summary = this.endSummary.get(startEdgePoint);
        if (summary == undefined) {
            this.endSummary.set(startEdgePoint, new Set([exitEdgePoint]));
        } else {
            summary.add(exitEdgePoint);
        }
        const callEdgePoints = this.inComing.get(startEdgePoint);
        if (callEdgePoints == undefined) {
            if (startEdgePoint.node.getCfg()!.getDeclaringMethod() == this.problem.getEntryMethod()) {
                return;
            }
            throw new Error('incoming does not have ' + startEdgePoint.node.getCfg()?.getDeclaringMethod().toString());
        }
        for (let callEdgePoint of callEdgePoints) {
            let returnSite: Stmt = this.getReturnSiteOfCall(callEdgePoint.node);
            let returnFlowFunc: FlowFunction<D> = this.problem.getExitToReturnFlowFunction(exitEdgePoint.node, returnSite, callEdgePoint.node);
            for (let fact of returnFlowFunc.getDataFacts(exitEdgePoint.fact)) {
                let returnSitePoint: PathEdgePoint<D> = new PathEdgePoint<D>(returnSite, fact);
                let cacheEdge: CallToReturnCacheEdge<D> = new PathEdge<D>(callEdgePoint, returnSitePoint);
                let summaryEdgeHasCacheEdge = false;
                for (const sEdge of this.summaryEdge) {
                    if (sEdge.edgeStart == callEdgePoint && sEdge.edgeEnd.node == returnSite && sEdge.edgeEnd.fact == fact) {
                        summaryEdgeHasCacheEdge = true;
                        break;
                    }
                }
                if (!summaryEdgeHasCacheEdge) {
                    this.summaryEdge.add(cacheEdge);
                    let startOfCaller: Stmt = this.getStartStmt(callEdgePoint.node);
                    for (let pathEdge of this.pathEdgeSet) {
                        if (pathEdge.edgeStart.node == startOfCaller && pathEdge.edgeEnd == callEdgePoint) {
                            this.propagate(new PathEdge<D>(pathEdge.edgeStart, returnSitePoint));
                        }
                    }
                }
            }
        }
    }

    protected processNormalNode(edge: PathEdge<D>) {
        let start: PathEdgePoint<D> = edge.edgeStart;
        let end: PathEdgePoint<D> = edge.edgeEnd;
        let stmts: Stmt[] = [...this.getChildren(end.node)].reverse();
        for (let stmt of stmts) {
            let flowFunction: FlowFunction<D> = this.problem.getNormalFlowFunction(end.node, stmt);
            let set: Set<D> = flowFunction.getDataFacts(end.fact);
            for (let fact of set) {
                if (end.node instanceof ArkThrowStmt) {
                    stmt = [...this.getChildren(stmt)][0];
                }
                let edgePoint: PathEdgePoint<D> = new PathEdgePoint<D>(stmt, fact);
                const edge = new PathEdge<D>(start, edgePoint);
                this.propagate(edge);
                this.laterEdges.add(edge);
            }
        }
    }

    protected processCallNode(edge: PathEdge<D>) {
        let start: PathEdgePoint<D> = edge.edgeStart;
        let callEdgePoint: PathEdgePoint<D> = edge.edgeEnd;
        const invokeStmt = callEdgePoint.node as ArkInvokeStmt;
        let callees = this.getCallees(invokeStmt);
        let returnSite: Stmt = this.getReturnSiteOfCall(callEdgePoint.node);
        for (let callee of callees) {
            let callFlowFunc: FlowFunction<D> = this.problem.getCallFlowFunction(invokeStmt, callee);
            if (!callee || !callee.getCfg()) {
                // todo: 检查为什么可能出现空cfg
                logger.info('******* undefined cfg  ' + this.scene.getRealProjectDir());
                continue;
            }
            let firstStmt: Stmt = getThisAssignStmt(callee);
            let facts: Set<D> = callFlowFunc.getDataFacts(callEdgePoint.fact);
            for (let fact of facts) {
                this.callNodeFactPropagate(edge, firstStmt, fact);
            }
        }
        let callToReturnflowFunc: FlowFunction<D> = this.problem.getCallToReturnFlowFunction(edge.edgeEnd.node, returnSite);
        let set: Set<D> = callToReturnflowFunc.getDataFacts(callEdgePoint.fact);
        for (let fact of set) {
            this.propagate(new PathEdge<D>(start, new PathEdgePoint<D>(returnSite, fact)));
        }
        for (let cacheEdge of this.summaryEdge) {
            if (cacheEdge.edgeStart === edge.edgeEnd && cacheEdge.edgeEnd.node === returnSite) {
                this.propagate(new PathEdge<D>(start, cacheEdge.edgeEnd));
            }
        }
    }

    protected callNodeFactPropagate(edge: PathEdge<D>, firstStmt: Stmt, fact: D): void {
        let callEdgePoint: PathEdgePoint<D> = edge.edgeEnd;
        // method start loop path edge
        let startEdgePoint: PathEdgePoint<D> = new PathEdgePoint(firstStmt, fact);
        this.propagate(new PathEdge<D>(startEdgePoint, startEdgePoint));
        //add callEdgePoint in inComing.get(startEdgePoint)
        let coming: Set<PathEdgePoint<D>> | undefined = undefined;
        for (const incoming of this.inComing.keys()) {
            if (incoming.fact == startEdgePoint.fact && incoming.node == startEdgePoint.node) {
                coming = this.inComing.get(incoming);
                break;
            }
        }
        if (coming == undefined) {
            this.inComing.set(startEdgePoint, new Set([callEdgePoint]));
        } else {
            coming.add(callEdgePoint);
        }
        let exitEdgePoints: Set<PathEdgePoint<D>> = new Set();
        for (const end of Array.from(this.endSummary.keys())) {
            if (end.fact == fact && end.node == firstStmt) {
                exitEdgePoints = this.endSummary.get(end)!;
            }
        }
        let returnSite: Stmt = this.getReturnSiteOfCall(callEdgePoint.node);
        for (let exitEdgePoint of exitEdgePoints) {
            let returnFlowFunc = this.problem.getExitToReturnFlowFunction(exitEdgePoint.node, returnSite, callEdgePoint.node);
            for (let returnFact of returnFlowFunc.getDataFacts(exitEdgePoint.fact)) {
                this.summaryEdge.add(new PathEdge<D>(edge.edgeEnd, new PathEdgePoint<D>(returnSite, returnFact)));
            }
        }
    }

    protected doSolve() {
        while (this.workList.length != 0) {
            let pathEdge: PathEdge<D> = this.workList.shift()!;
            if (this.laterEdges.has(pathEdge)) {
                this.laterEdges.delete(pathEdge);
            }
            let targetStmt: Stmt = pathEdge.edgeEnd.node;
            if (!targetStmt) {
                // todo：检查为什么targetstmt会为空
                // 当连续两次try时，第一个try block的successor的stmts为空
                logger.info('******* undefined targetstmt  ' + this.scene.getRealProjectDir())
                continue
            }
            if (this.isCallStatement(targetStmt)) {
                // todo: 赋值语句右操作数也可能有匿名函数作为参数
                this.processCallNode(pathEdge);
            } else if (this.isExitStatement(targetStmt)) {
                this.processExitNode(pathEdge);
            } else {
                this.processNormalNode(pathEdge);
            }
        }
    }

    protected isCallStatement(stmt: Stmt): boolean {
        // 用内部应用测试时出现Stmt为undefined的情况，但还无法接触到
        for (const expr of stmt.getExprs()) {
            if (expr instanceof ArkPtrInvokeExpr) {
                const ptrType = expr.getFuncPtrLocal().getType();
                if (ptrType instanceof FunctionType) {
                    const file = this.scene.getFile(ptrType.getMethodSignature().getDeclaringClassSignature().getDeclaringFileSignature());
                    if (file && this.scene.getFiles().includes(file)) {
                        return true;
                    }
                }
            }
            if (expr instanceof AbstractInvokeExpr) {
                const file = this.scene.getFile(expr.getMethodSignature().getDeclaringClassSignature().getDeclaringFileSignature());
                if (file && this.scene.getFiles().includes(file)) {
                    return true;
                }
                if (stmt instanceof ArkInvokeStmt && getRecallMethodInParam(stmt)) {
                    return true;
                }
                // 由于底座super Expr缺陷，特殊处理
                if (expr.getMethodSignature().getMethodSubSignature().getMethodName() == "super") {
                    return true;
                }
            }
        }
        return false;
    }

    protected isExitStatement(stmt: Stmt): boolean {
        return stmt instanceof ArkReturnStmt || stmt instanceof ArkReturnVoidStmt;
    }

    public getPathEdgeSet(): Set<PathEdge<D>> {
        return this.pathEdgeSet;
    }
}

// export function factEqual<D extends object>(fact1: D, fact2: D): boolean {
//     if (fact1 instanceof TaintFact && fact2 instanceof TaintFact) {
//         return fact1.getValue() == fact2.getValue();
//     }
//     return fact1 == fact2;
// }
