import { Config, Pass } from "../../core/Pass";
import { Unit } from "../../core/Unit";
import { ArkFunc } from "../../mir/ArkFunc";
import { MirFmt, MirStmt } from "../../mir/Mir";

class CacheFmt implements MirFmt {
    nodes: Map<Unit, number> = new Map();
    format(unit: MirStmt): string {
        if (this.nodes.has(unit)) {
            return `$n${this.nodes.get(unit)}`;
        }
        this.nodes.set(unit, this.nodes.size);
        return unit.format(this);
    }
}

export class Mir2Text implements Pass<ArkFunc, void, string[]> {
    constructor() {
    }
    
    get name(): string {
        return "mir nodes to string";
    }

    setConfig(config: Config): void {
    }

    run(t: ArkFunc): string[] {
        let fmt = new CacheFmt();
        let insts = [];
        for (let block of t.blocks) {
            for (let inst of block.stmts()) {
                insts.push((inst as MirStmt).format(fmt))
            }
        }
        return insts
    }
}