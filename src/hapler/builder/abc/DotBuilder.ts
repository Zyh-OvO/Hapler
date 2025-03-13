import { AbcProj } from "../../model/abc/AbcProj";
import * as fs from 'fs';
import { Abc2Dot } from "../../pass/abc/Cfg2Dot";
import path from "path";

export class AbcDotBuilder {
    build(proj: AbcProj, saveDir: string) {
        let pass = new Abc2Dot();

        for (let [k, v] of proj.funcs) {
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