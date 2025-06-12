import { ArkInvokeStmt, Stmt } from "../core/base/Stmt";
import { FlowFunction } from "../core/dataflow/DataflowProblem";
import { PathEdge, PathEdgePoint } from "../core/dataflow/Edge";
import { Scene } from "../Scene";
import { DataflowSolver } from "./DataflowSolver";
import { TaintAnalysisChecker } from "./TaintAnalysis";
import { TaintFact } from "./TaintFact";
import { Local } from "../core/base/Local";
import { ArkArrayRef, ArkInstanceFieldRef } from "../core/base/Ref";
import { FunctionType } from "../core/base/Type";
import { PointerAnalysis } from "../callgraph/pointerAnalysis/PointerAnalysis";

export class TaintAnalysisSolver extends DataflowSolver<TaintFact> {
    constructor(problem: TaintAnalysisChecker, scene: Scene, pta?: PointerAnalysis) {
        super(problem, scene, pta);
    }

}