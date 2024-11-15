import { BlockRegs, BuildBlock } from "../../../builder/mir/Abc2Mir";
import { Block } from "../../../core/CFG";
import { Config, Pass } from "../../../core/Pass";
import { MirFunc } from "../../../model/mir/MirFunc";
import { MirPhi, MirStmt, MirVar } from "../../../model/mir/Mir";
import { MirFuncArg, MirFuncPass, MirFuncPassMgr } from "../FuncPass";
import { DebugAsserts } from "../../../utils/DebugAsserts";
import { PhiSet } from "./PhiElimination";

export class BlockRegArr implements MirFuncArg {
    private blockReg_: BuildBlock[];

    constructor() {
        this.blockReg_ = [];
    }

    addBlockReg(buildBlock: BuildBlock) {
        this.blockReg_.push(buildBlock);
    }

    get blockReg(): BuildBlock[] {
        return this.blockReg_;
    }
}

export class ReachDef implements MirFuncPass {
    get name(): string {
        return "detach local used stmts";
    }

    run(t: MirFunc, ctx: MirFuncPassMgr): void {
        let blockRegArr = ctx.args.take(BlockRegArr);
        if (!blockRegArr) {
            DebugAsserts.assert(false, `must have blockReg ctx parameter`);
            return;
        }
        let blockRegMap: Map<Block, BlockRegs> = new Map();
        for(let buildBlock of blockRegArr.blockReg) {
            blockRegMap.set(buildBlock.block, buildBlock.regs);
        }

        let inDef: Map<Block, Set<MirStmt>> = new Map();
        let outDef: Map<Block, Set<MirStmt>> = new Map();

        t.blocks.forEach(block => {
            inDef.set(block, new Set());
            outDef.set(block, new Set());
        });

        let changed = true;
        while (changed) {
            changed = false;
            t.blocks.forEach(block => {
                let gen: Set<MirStmt> = new Set();
                let kill: Set<MirStmt> = new Set();

                let defs = blockRegMap.get(block)!.defs;
                for (let stmt of defs) {
                    gen.add(stmt);
                }
                inDef.get(block)!.forEach((stmt) => {
                    //todo: match kill & gen the same var
                    if (gen.has(stmt)) {
                        kill.add(stmt);
                    }
                });
                    
                // 计算 in[block] 为每个前驱的 out[pred] 的并集
                let inSet: Set<MirStmt> = new Set();
                block.prevs.forEach((pred: Block) => {
                    outDef.get(pred)!.forEach(def => inSet.add(def));
                });

                if (!this.setEquals(inDef.get(block)!, inSet)) {
                    changed = true;
                    inDef.set(block, inSet);
                }

                // out[block] = (in[block] - kill) ∪ gen
                let outSet = new Set<MirStmt>([...inSet].filter(def => !kill.has(def)));
                gen.forEach(def => outSet.add(def));

                if (!this.setEquals(outDef.get(block)!, outSet)) {
                    changed = true;
                    outDef.set(block, outSet);
                }
            });
        }

        t.blocks.forEach(block => {
            for (let stmt of block.stmts()){
                if (stmt instanceof MirVar) {
                    //todo: match def & use the same var
                    let reachingDefs = Array.from(inDef.get(block)!)
                    .filter(def => def instanceof MirVar && (def as MirVar) === stmt);
        
                    if (reachingDefs.length === 1) {
                        block.replace(stmt,reachingDefs[0]);
                    } else if (reachingDefs.length > 1) {
                        let phiNode = new MirPhi(reachingDefs);
                        block.replace(stmt,phiNode);
                    }
                }
            }
        });
    }

    setEquals(setA: Set<any>, setB: Set<any>): boolean {
        if (setA.size !== setB.size) return false;
        for (let val of setA) {
            if (!setB.has(val)) return false;
        }
        return true;
    }
}