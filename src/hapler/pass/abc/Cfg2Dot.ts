import { AbcBlock } from "../../model/abc/AbcBlock";
import { AbcFunc } from "../../model/abc/AbcFunc";
import { Pass } from "../../core/Pass";

export class Abc2Dot implements Pass<AbcFunc, void, string> {
    get name(): string {
        throw new Error("Method not implemented.");
    }
    run(t: AbcFunc): string {
        // bfs遍历CFG，生成DOT文件(subgraph)
        let visited = new Set<AbcBlock>();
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
                let to = next as AbcBlock;
                dot += `\t"${t.name}[${block.label}]" -> "${t.name}[${to.label}]";\n`;
                queue.push(to);
            }
        }

        for (let block of t.blocks) {
            let label = `label:${block.label}`;
            for(let inst of block.insts) {
                label += `\n${inst.toString().replace(/"/g, '\\"')}`;
            }
            dot += `\t"${t.name}[${block.label}]" [label="${label}"];\n`;
        }

        dot += "}\n";
        return dot;
    }
}