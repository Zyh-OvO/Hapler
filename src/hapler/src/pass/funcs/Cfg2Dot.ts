import { AbcBlock } from "../../abc/AbcBlock";
import { AbcFunc } from "../../abc/AbcFunc";
import { Config, Pass } from "../../core/Pass";
import { ArkBlock } from "../../mir/ArkBlock";
import { ArkFunc } from "../../mir/ArkFunc";

export class Cfg2Dot implements Pass<ArkFunc,void,string> {
    get name(): string {
        throw new Error("Method not implemented.");
    }
    setConfig(config: Config): void {
        throw new Error("Method not implemented.");
    }
    run(t: ArkFunc): string {
        // bfs遍历CFG，生成DOT文件(subgraph)
        let visited = new Set<ArkBlock>();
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
                let to = next as ArkBlock;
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