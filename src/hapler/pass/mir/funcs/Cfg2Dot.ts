import { MirStmt } from "../../../model/mir/Mir";
import { MirBlock } from "../../../model/mir/MirBlock";
import { MirFunc } from "../../../model/mir/MirFunc";
import { MirFuncPass } from "../FuncPass";
import { CacheFmt } from "./Mir2Text";

export class Mir2Dot implements MirFuncPass<string> {
    get name(): string {
        throw new Error("Method not implemented.");
    }
    run(t: MirFunc): string {
        // bfs遍历CFG，生成DOT文件(subgraph)
        let visited = new Set<MirBlock>();
        let queue = [t.body.entry];

        let dot = `subgraph "cluster_${t.name}" {\n`;
        dot += `\tlabel="${t.name}";\n`;

        while (queue.length > 0) {
            let block = queue.shift()!;
            if (visited.has(block)) {
                continue;
            }
            visited.add(block);

            for (let next of block.nexts) {
                let to = next as MirBlock;
                dot += `\t"${t.name}[${block.label}]" -> "${t.name}[${to.label}]";\n`;
                queue.push(to);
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