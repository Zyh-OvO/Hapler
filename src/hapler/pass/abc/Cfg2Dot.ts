import { AbcBlock } from "../../model/abc/AbcBlock";
import { AbcFunc } from "../../model/abc/AbcFunc";
import { Pass } from "../../core/Pass";
import { DebugAsserts } from "../../utils/DebugAsserts";

export class Abc2Dot implements Pass<AbcFunc, void, string> {
    get name(): string {
        return "transform AbcFunc's Cfg to Dot";
    }

    run(t: AbcFunc): string {
        let dot = `subgraph "cluster_${t.name}" {\n`;
        dot += `\tlabel="${t.name}";\n`;

        for (const block of t.blocks) {
            for (const next of block.nexts) {
                dot += `\t"${t.name}[${block.label}]" -> "${t.name}[${next.label}]";\n`;
            }
        }

        for (const trap of t.traps) {
            let tryBlock = trap.tries[0];
            DebugAsserts.assert(tryBlock !== undefined, `Trap must have at least one try block`);
            let catchBlock = trap.catches[0];
            DebugAsserts.assert(catchBlock !== undefined, `Trap must have at least one catch block`);
            dot += `\t"${t.name}[${tryBlock.label}]" -> "${t.name}[${catchBlock.label}]" [style=dashed, color=red];\n`;
        }

        for (let block of t.blocks) {
            let label = `label:${block.label}`;
            for (let inst of block.insts) {
                label += `\n${inst.toString().replace(/"/g, '\\"')}`;
            }
            dot += `\t"${t.name}[${block.label}]" [label="${label}"];\n`;
        }

        dot += "}\n";

        let trapSubGraphDot = `subgraph "cluster_trap" {\n`;
        trapSubGraphDot += `\tlabel="traps";\n`;
        trapSubGraphDot += `\tnode [shape=box];\n`;

        // node
        for (let i = 0; i < t.traps.length; i++) {
            let label = `trap${i}`;
            let tryLabel = "try: ";
            for (const tryBlock of t.traps[i].tries) {
                tryLabel += tryBlock.label + "\n";
            }
            let catchLabel = "catch: ";
            for (const catchBlock of t.traps[i].catches) {
                catchLabel += catchBlock.label + "\n";
            }
            label += `\n${tryLabel}\n${catchLabel}`;
            trapSubGraphDot += `\t"trap${i}" [label="${label}"];\n`;
        }

        // edge
        for (let i = 0; i < t.traps.length - 1; i++) {
            trapSubGraphDot += `\t"trap${i}" -> "trap${i + 1}" [style=invis];\n`;
        }

        trapSubGraphDot += "}\n";

        return dot + trapSubGraphDot;
    }
}