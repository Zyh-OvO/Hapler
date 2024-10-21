import { AbcProj } from "../../abc/AbcProj";
import * as fs from 'fs';

export class DotBuilder {
    static build(proj: AbcProj, savePath: string) {
        let dot = `digraph G {\n`;
        for (let [k, v] of proj.funcs) {
            // add tab for each line of v.dot
            dot += v.dot.split("\n").map((v) => `\t${v}`).join("\n");
            dot += "\n";
        }
        dot += `}\n`;
        fs.writeFile(savePath, dot, (err) => {
            if (err) {
                console.log("write DOT file failed");
            }
        });
    }
}