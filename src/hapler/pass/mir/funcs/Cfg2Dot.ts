import { MirStmt } from "../../../model/mir/Mir";
import { MirBlock } from "../../../model/mir/MirBlock";
import { MirFunc } from "../../../model/mir/MirFunc";
import { MirFuncPass } from "../FuncPass";
import { CacheFmt } from "./Mir2Text";

export class Mir2Dot implements MirFuncPass<string> {
    get name(): string {
        return "transform MirFunc's Cfg to Dot";
    }
    run(t: MirFunc): string {
        let dot = `subgraph "cluster_${t.name}" {\n`;
        dot += `\tlabel="${t.name}";\n`;

        for (const block of t.blocks) {
            for (const next of block.nexts) {
                dot += `\t"${t.name}[${block.label}]" -> "${t.name}[${next.label}]";\n`;
            }
        }

        let fmt = new CacheFmt();
        for (let block of t.blocks) {
            let label = `label:${block.label}`;

            let insts = [];
            for (let inst of block.stmts()) {
                let ins = fmt.stmt(inst as MirStmt);
                fmt.lines.push(ins);
            }
            insts.push(...fmt.take());

            for (let inst of insts) {
                label += `\n${inst.replace(/"/g, '\\"')}`;
            }

            dot += `\t"${t.name}[${block.label}]" [label="${label}"];\n`;
        }

        dot += "}\n";
        return dot;
    }
}