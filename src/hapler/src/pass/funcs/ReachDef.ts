import { BlockRegs } from "../../builder/mir/Abc2Mir";
import { Block } from "../../core/CFG";
import { Config, Pass } from "../../core/Pass";
import { Unit } from "../../core/Unit";
import { ArkBlock } from "../../mir/ArkBlock";
import { ArkFunc } from "../../mir/ArkFunc";
import { MirPhi, MirStmt, MirVar } from "../../mir/Mir";

export class ReachDef implements Pass<ArkFunc>{
    static blockRegMap: Map<Block, BlockRegs> = new Map();

    get name(): string {
        return "detach local used stmts";
    }
    setConfig(config: Config): void {
        // ignore, no config
    }

    static addBlockReg(block: Block, reg: BlockRegs): void {
        this.blockRegMap.set(block, reg);
    }

    static getBlockReg(block: Block): BlockRegs | undefined {
        return this.blockRegMap.get(block);
    }

    static clearBlockRegMap(): void {
        this.blockRegMap.clear();
    }

    run(t: ArkFunc): void {  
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

                let defs = ReachDef.getBlockReg(block)!.defs;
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
                        block.stmts().replace(stmt,reachingDefs[0]);
                    } else if (reachingDefs.length > 1) {
                        let phiNode = new MirPhi(reachingDefs);
                        block.stmts().replace(stmt,phiNode);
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