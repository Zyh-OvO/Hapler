import * as fs from 'fs';
import path from "path";
import { MirProj } from "../../model/mir/MirProj";
import { Mir2Dot } from "../../pass/mir/funcs/Cfg2Dot";
import { MirFunc } from '../../model/mir/MirFunc';

export class MirDotBuilder {
    build(proj: MirProj, saveDir: string) {
        let pass = new Mir2Dot();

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
                queue.push(subFunc.mirFunc);
            }
        }

        for (let v of funcs) {
            let dot = `digraph G {\n`;
            let funcDot = pass.run(v);
            funcDot = funcDot.split("\n").map((v) => `\t${v}`).join("\n");
            dot += funcDot;
            dot += '}\n';

            let filePath = path.join(saveDir, `${v.name}.dot`);
            // 确保目录存在
            fs.mkdirSync(saveDir, { recursive: true });
            fs.writeFileSync(filePath, dot);
        }
    }
}