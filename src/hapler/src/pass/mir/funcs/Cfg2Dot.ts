import { AbcBlock } from "../../../model/abc/AbcBlock";
import { AbcFunc } from "../../../model/abc/AbcFunc";
import { Config, Pass } from "../../../core/Pass";
import { MirBlock } from "../../../model/mir/MirBlock";
import { MirFunc } from "../../../model/mir/MirFunc";
import { MirFuncPass } from "../FuncPass";

export class Cfg2Dot implements MirFuncPass<string> {
    get name(): string {
        throw new Error("Method not implemented.");
    }
    setConfig(config: Config): void {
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

        for (let block of t.body.blocks) {
            dot += `\t"${t.name}[${block.label}]" [label="${block.label}"];\n`;
        }

        dot += "}\n";
        return dot;
    }
}