import { AbcFunc } from '../../model/abc/AbcFunc';
import { AbcProj } from '../../model/abc/AbcProj';
import { BuildCfg } from '../../pass/abc/BuildCfg';
import { DeadBlocks } from '../../pass/abc/DeadBlocks';
import { InitLex } from '../../pass/abc/InitLex';
import { UpdateLex } from '../../pass/abc/LexUpdate';
import { CodeParser } from './CodeParser';
import { MergeAbcBlocks } from '../../pass/abc/MergeAbcBlocks';
import { Abc2Dot } from '../../pass/abc/Abc2Dot';
import { Abc2Text } from '../../pass/abc/Abc2Text';


export class AbcBuilder {

    build(codeDir: string, recodePath: string, literalPath: string): AbcProj {
        let abcProj = CodeParser.fromPath(codeDir, recodePath, literalPath);

        for (let [, v] of abcProj.funcs) {
            this.funcPass(v);
        }

        return abcProj;
    }

    funcPass(func: AbcFunc) {
        // disable unused import check
        [Abc2Dot, Abc2Text];
        let passes = [
            // Abc2Text,
            BuildCfg,
            DeadBlocks,
            MergeAbcBlocks,
            // Abc2Dot,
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