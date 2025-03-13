import { AbcProj } from "../../model/abc/AbcProj";
import * as fs from 'fs';
import { Cfg2Dot } from "../../pass/abc/Cfg2Dot";
import path from "path";

export class DotBuilder {
    build(proj: AbcProj, saveDir: string) {
        let pass = new Cfg2Dot();

        for (let [k, v] of proj.funcs) {
            let dot = `digraph G {\n`;
            let funcDot = pass.run(v);
            funcDot = funcDot.split("\n").map((v) => `\t${v}`).join("\n");
            dot += funcDot;
            dot += '}\n';

            let filePath = path.join(saveDir, `${v.name}.dot`);
            // 确保目录存在
            fs.mkdir(saveDir, { recursive: true }, (err) => {
                if (err) throw err;

                // 在目录创建完成后写入文件
                fs.writeFile(filePath, dot, (err) => {
                    if (err) throw err;
                });
            });
        }
    }
}