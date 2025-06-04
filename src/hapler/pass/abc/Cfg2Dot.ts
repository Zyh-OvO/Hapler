import { AbcBlock } from "../../model/abc/AbcBlock";
import { AbcFunc } from "../../model/abc/AbcFunc";
import { Pass } from "../../core/Pass";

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

        for (let block of t.blocks) {
            let label = `label:${block.label}`;
            for (let inst of block.insts) {
                label += `\n${inst.toString().replace(/"/g, '\\"')}`;
            }
            dot += `\t"${t.name}[${block.label}]" [label="${label}"];\n`;
        }

        dot += "}\n";
        return dot;
    }
}