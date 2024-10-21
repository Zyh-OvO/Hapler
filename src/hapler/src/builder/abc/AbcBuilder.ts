import { AbcFunc } from "../../abc/AbcFunc";
import { AbcProj } from "../../abc/AbcProj";
import { Pass } from "../../core/Pass";
import { BuildCfg } from "../../pass/abc/BuildCfg";
import { Cfg2Dot } from "../../pass/abc/Cfg2Dot";
import { DeadBlocks } from "../../pass/abc/DeadBlocks";
import { InitLex } from "../../pass/abc/InitLex";
import { UpdateLex } from "../../pass/abc/LexUpdate";
import { DotBuilder } from "./DotBuilder";
import { JsonParser } from "./JsonParser";

export class AbcBuilder {

    build(path: string): AbcProj {
        let arkProj = JsonParser.fromPath(path);

        for (let [k, v] of arkProj.funcs) {
            this.funcPass(v);
        }

        DotBuilder.build(arkProj, "../../../preview/abc.dot");

        return arkProj;
    }

    funcPass(func: AbcFunc) {
        let passes = [
            BuildCfg,
            DeadBlocks,
            InitLex,
            UpdateLex,
            Cfg2Dot
        ]

        for (let Ptype of passes) {
            let pass = new Ptype();
            pass.run(func);
        }
    }
}