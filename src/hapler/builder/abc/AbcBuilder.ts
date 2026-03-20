import { AbcFunc } from '../../model/abc/AbcFunc';
import { AbcProj } from '../../model/abc/AbcProj';
import { BuildCfg } from '../../pass/abc/BuildCfg';
import { DeadBlocks } from '../../pass/abc/DeadBlocks';
import { InitLex } from '../../pass/abc/InitLex';
import { CodeParser } from './CodeParser';
import { MergeBlocks } from '../../pass/abc/MergeBlocks';
import { Abc2Dot } from '../../pass/abc/Abc2Dot';
import { Abc2Text } from '../../pass/abc/Abc2Text';
import { RPOSort } from '../../pass/abc/RPOSort';
import { HaplerConfigs } from '../../HaplerConfigs';
import Logger, { LOG_MODULE_TYPE } from '../../../utils/logger';
import { OpcodeParser } from './OpcodeParser';
import { RecordParser } from './RecordParser';
import { AbcFuncCtx } from '../../pass/abc/AbcFuncPass';
import { FILE_FAILED_NOTATION } from '../../common/Const';

const logger = Logger.getLogger(LOG_MODULE_TYPE.HAPLER, 'AbcBuilder');

export class AbcBuilder {

    build(opPath: string, codeDir: string, recordPath: string, literalsPath: string): AbcProj {
        OpcodeParser.fromPath(opPath);
        let abcProj = new AbcProj();
        RecordParser.fromPath(abcProj, recordPath, literalsPath);
        CodeParser.fromPath(abcProj, codeDir);

        for (let [, v] of abcProj.funcs) {
            this.funcPass(v);
        }

        return abcProj;
    }

    funcPass(func: AbcFunc) {
        // disable unused import check
        [Abc2Dot, Abc2Text, RPOSort];
        let passes = [
            // Abc2Text,
            BuildCfg,
            // Abc2Dot,
            DeadBlocks,
            MergeBlocks,
            // Abc2Dot,
            InitLex,
            // RPOSort,
            // Abc2Text,
            // BuildECfg,
        ];
        const breakOnThrow = HaplerConfigs.BREAK_ON_THROW;

        try {
            let pass = new AbcFuncCtx(passes);
            pass.run(func);
        } catch (e) {
            logger.error(`${FILE_FAILED_NOTATION}  abc at ${func.name} failed ${e}`);
            if (breakOnThrow) {
                throw e;
            }
        }

    }
}