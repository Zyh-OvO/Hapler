import { AbcBlock } from "../../model/abc/AbcBlock";
import { AbcFunc } from "../../model/abc/AbcFunc";
import { Config, Pass } from "../../core/Pass";

import Logger, { LOG_MODULE_TYPE } from '../../utils/logger';

const logger = Logger.getLogger(LOG_MODULE_TYPE.ABC2ARKIR, 'abc2Text');

export class Abc2Text implements Pass<AbcFunc,void,string[]> {
    get name(): string {
        throw new Error("Method not implemented.");
    }
    setConfig(config: Config): void {
        throw new Error("Method not implemented.");
    }
    run(t: AbcFunc): string[] {
        let insts = [];
        for (let block of t.blocks) {
            insts.push(`:${block.label}`)
            for (let inst of block.insts) {
                insts.push(`  ${inst.toString()}`)
            }
        }
        logger.info(insts);
        return insts;
    }
}