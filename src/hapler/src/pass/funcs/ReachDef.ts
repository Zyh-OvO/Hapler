import { BlockRegs } from "../../builder/mir/Abc2Mir";
import { Block } from "../../core/CFG";
import { Config, Pass } from "../../core/Pass";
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

                // block.stmts().forEach(stmt => {
                //     if (stmt instanceof MirVar) {
                //         // 如果语句是变量定义，更新 gen 和 kill 集合
                //         gen.add(stmt);
                //         inSet.forEach(def => {
                //             // 假设 MirVar 已定义；从 inSet 中删除相同变量的先前定义
                //             if ((def as MirVar).value === stmt.value) {
                //                 kill.add(def);
                //             }
                //         });
                //     }
                // });
                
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