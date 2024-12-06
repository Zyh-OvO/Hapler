import { AbcFunc } from "../../model/abc/AbcFunc";
import { AbcProj } from "../../model/abc/AbcProj";
import { Pass } from "../../core/Pass";
import { BuildCfg } from "../../pass/abc/BuildCfg";
import { Cfg2Dot } from "../../pass/abc/Cfg2Dot";
import { DeadBlocks } from "../../pass/abc/DeadBlocks";
import { InitLex } from "../../pass/abc/InitLex";
import { UpdateLex } from "../../pass/abc/LexUpdate";
import { DotBuilder } from "./DotBuilder";
import { JsonParser } from "./JsonParser";
import { Abc2Text } from "../../pass/abc/abc2text";
import { MergeBlocks } from "../../pass/abc/MergeBlocks";

export class AbcBuilder {

    build(path: string): AbcProj {
        let arkProj = JsonParser.fromPath(path);

        for (let [k, v] of arkProj.funcs) {
            this.funcPass(v);
        }

        return arkProj;
    }

    funcPass(func: AbcFunc) {
        let passes = [
            BuildCfg,
            DeadBlocks,
            InitLex,
            UpdateLex,
            MergeBlocks,
            Abc2Text
        ]

        for (let Ptype of passes) {
            let pass = new Ptype();
            pass.run(func);
        }
    }
}