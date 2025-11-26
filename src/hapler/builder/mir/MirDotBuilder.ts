import * as fs from 'fs';
import path from "path";
import { MirProj } from "../../model/mir/MirProj";
import { MirFunc } from '../../model/mir/MirFunc';
import { CacheFmt } from '../../pass/mir/funcs/Mir2Text';
import { MirStmt } from '../../model/mir/Mir';

export class MirDotBuilder {
    build(proj: MirProj, saveDir: string) {
        let funcs: Set<MirFunc> = new Set();
        let queue: MirFunc[] = [];
        for (const mod of proj.modules()) {
            queue.push(mod.entry);
        }
        while (queue.length > 0) {
            let func = queue.shift()!;
            if (funcs.has(func)) {
                continue;
            }
            funcs.add(func);
            for (const cls of func.classes) {
                queue.push(cls.mirClass.ctor);
                for (const m of cls.mirClass.instMethods) {
                    queue.push(m.func);
                }
                for (const m of cls.mirClass.statMethods) {
                    queue.push(m.func);
                }
            }
            for (const subFunc of func.subFuncs) {
                queue.push(subFunc);
            }
        }

        for (let v of funcs) {
            let dot = `digraph G {\n`;
            let funcDot = this.genFuncDot(v);
            funcDot = funcDot.split("\n").map((v) => `\t${v}`).join("\n");
            dot += funcDot;
            dot += '\n}';

            // the filename on Windows couldn't include <, >, *, :, ", /, \, |, ?, abc currently only could has the first 3 symbols
            let filePath = path.join(saveDir, `${v.name.replace(/[<>*]/g, '_')}.dot`);
            // 确保目录存在
            fs.mkdirSync(saveDir, { recursive: true });
            fs.writeFileSync(filePath, dot);
        }
    }

    private genFuncDot(t: MirFunc): string {
        let dot = `subgraph "cluster_${t.name}" {\n`;
        dot += `\tlabel="${t.name}";\n`;

        for (const block of t.blocks) {
            for (const next of block.nexts) {
                dot += `\t"${t.name}[${block.label}]" -> "${t.name}[${next.label}]";\n`;
            }
        }

        for (const trap of t.traps) {
            let tryBlock = trap.tries[0];
            // DebugAsserts.assert(tryBlock !== undefined, `Trap must have at least one try block`);
            let catchBlock = trap.catches[0];
            // DebugAsserts.assert(catchBlock !== undefined, `Trap must have at least one catch block`);
            if (!tryBlock || !catchBlock) {
                continue;
            }
            dot += `\t"${t.name}[${tryBlock.label}]" -> "${t.name}[${catchBlock.label}]" [style=dashed, color=red];\n`;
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

        trapSubGraphDot += "}";

        return dot + trapSubGraphDot;
    }
}