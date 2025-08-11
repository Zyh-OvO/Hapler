import { AbcFunc } from '../../model/abc/AbcFunc';
import { AbcProj } from '../../model/abc/AbcProj';
import { BuildCfg } from '../../pass/abc/BuildCfg';
import { DeadBlocks } from '../../pass/abc/DeadBlocks';
import { InitLex } from '../../pass/abc/InitLex';
import { UpdateLex } from '../../pass/abc/LexUpdate';
import { JsonParser } from './JsonParser';
import { Abc2Text } from '../../pass/abc/abc2text';
import { MergeAbcBlocks } from '../../pass/abc/MergeAbcBlocks';
import { BuildECfg } from '../../pass/abc/BuildECfg';

export class AbcBuilder {

    build(codePath: string, literalsPath: string): AbcProj {
        let abcProj = JsonParser.fromPath(codePath, literalsPath);

        for (let [k, v] of abcProj.funcs) {
            this.funcPass(v);
        }

        return abcProj;
    }

    funcPass(func: AbcFunc) {
        let passes = [
            BuildCfg,
            DeadBlocks,
            MergeAbcBlocks,
            InitLex,
            UpdateLex,
            // Abc2Text,
            // BuildECfg,
        ];

        for (let Ptype of passes) {
            let pass = new Ptype();
            pass.run(func);
        }
    }
}