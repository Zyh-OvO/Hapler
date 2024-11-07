import { Config, Pass } from "../../core/Pass";
import { ArkFunc } from "../../mir/ArkFunc";
import { MirFmt, MirStmt } from "../../mir/Mir";

class CacheFmt implements MirFmt {
    nodes: Map<MirStmt, number> = new Map();
    format(unit: MirStmt): string {
        if (this.nodes.has(unit)) {
            return `$n${this.nodes.get(unit)}`;
        }
        this.nodes.set(unit, this.nodes.size);
        return unit.format(this);
    }
    id(unit: MirStmt):number{
        return this.nodes.get(unit)!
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
            insts.push(`:${block.label}`)
            for (let inst of block.stmts()) {
                // console.log(inst);
                let ins = fmt.format(inst as MirStmt);
                insts.push(`${fmt.id(inst as MirStmt)}:${ins}`)
            }
        }
        return insts
    }
}