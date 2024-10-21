import { AbcProj } from "../../abc/AbcProj";
import * as fs from 'fs';
import { Cfg2Dot } from "../../pass/abc/Cfg2Dot";

// todo: 按函数生成dot
export class DotBuilder {
    build(proj: AbcProj, savePath: string) {
        let pass = new Cfg2Dot();
        let dot = `digraph G {\n`;
        for (let [k, v] of proj.funcs) {
            let funcDot = pass.run(v);
            funcDot = funcDot.split("\n").map((v) => `\t${v}`).join("\n");
            dot += funcDot;
        }
        dot += `}\n`;
        fs.writeFileSync(savePath, dot);
    }
}