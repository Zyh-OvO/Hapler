import * as fs from 'fs';
import path from "path";
import { MirProj } from "../../model/mir/MirProj";
import { Mir2Dot } from "../../pass/mir/funcs/Cfg2Dot";
import { MirFunc } from '../../model/mir/MirFunc';

export class MirDotBuilder {
    build(proj: MirProj, saveDir: string) {
        let pass = new Mir2Dot();

        let funcs: MirFunc[] = [];

        for (let mod of proj.modules()) {
            let entryFunc = mod.entry;
            funcs.push(entryFunc);
            funcs.push(...entryFunc.subFuncs);
            for (let cls of entryFunc.classes) {
                funcs.push(cls.ctor);
                for (let m of cls.instMethods) {
                    funcs.push(m.func);
                }
                for (let m of cls.statMethods) {
                    funcs.push(m.func);
                }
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