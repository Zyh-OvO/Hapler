import { AbcFunc } from "../../abc/AbcFunc";
import { AbcProj } from "../../abc/AbcProj";
import { Pass } from "../../core/Pass";
import { BuildCfg } from "../../pass/abc/BuildCfg";
import { DeadBlocks } from "../../pass/abc/DeadBlocks";
import { InitLex } from "../../pass/abc/InitLex";
import { UpdateLex } from "../../pass/abc/LexUpdate";
import { JsonParser } from "./JsonParser";
type FPass = Pass<AbcFunc>;
export class AbcBuilder {

    build(path: string): AbcProj {
        let arkProj = JsonParser.fromPath(path);

        for (let [k, v] of arkProj.funcs) {
            this.funcPass(v);
        }

        return arkProj;
    }

    funcPass(func: AbcFunc) {
        let pass;
        pass = new BuildCfg();
        pass.run(func);

        pass = new DeadBlocks();
        pass.run(func);

        pass = new InitLex();
        pass.run(func);

        pass = new UpdateLex();
        pass.run(func);
    }
}