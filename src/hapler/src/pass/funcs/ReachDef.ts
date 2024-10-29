import { BlockRegs } from "../../builder/mir/Abc2Mir";
import { Block } from "../../core/CFG";
import { Config, Pass } from "../../core/Pass";
import { Unit } from "../../core/Unit";
import { ArkBlock } from "../../mir/ArkBlock";
import { ArkFunc } from "../../mir/ArkFunc";
import { MirStmt, MirVar } from "../../mir/Mir";

export class ReachDef implements Pass<ArkFunc>{
    get name(): string {
        return "detach local used stmts";
    }
    setConfig(config: Config): void {
        // ignore, no config
    }

    getBlock(reg:BlockRegs):ArkBlock{
        return new ArkBlock("");
    }

    run(t: ArkFunc): void {
        // // inputs
        // let regs:BlockRegs[] = [];

        // for (let reg of regs){
            
        // }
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

                for (let stmtLink of block.stmts()) {
                    let stmt = stmtLink as MirStmt;
                    if (stmt.withDefs) {
                        gen.add(stmt);
                        inDef.get(block)!.forEach((existingStmt) => {
                            if (existingStmt.withDefs && existingStmt.useAt(0) === stmt.useAt(0)) {
                                kill.add(existingStmt);
                            }
                        });
                    }
                }
                    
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

    }

    setEquals(setA: Set<any>, setB: Set<any>): boolean {
        if (setA.size !== setB.size) return false;
        for (let val of setA) {
            if (!setB.has(val)) return false;
        }
        return true;
    }
}