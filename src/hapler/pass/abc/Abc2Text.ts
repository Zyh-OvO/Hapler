import { AbcFunc } from "../../model/abc/AbcFunc";
import { Pass } from "../../core/Pass";

import Logger, { LOG_MODULE_TYPE } from '../../../utils/logger';
import path from 'path';
import fs from 'fs';

const logger = Logger.getLogger(LOG_MODULE_TYPE.HAPLER, 'abc2Text');

export class Abc2Text implements Pass<AbcFunc, void, void> {
    static outdir: string = './dots/abc/txt';
    text: string = '';

    get name(): string {
        throw new Error("Method not implemented.");
    }

    writeLn(s: string): void {
        this.text += `${s}\n`;
    }

    run(func: AbcFunc): void {
        let num = 0;
        this.writeLn(`Function: ${func.sign}`);
        for (let block of func.blocks) {
            this.writeLn(`:${block.label}`);
            for (let inst of block.insts) {
                this.writeLn(`  ${inst.toString()}`);
            }
        }
        for (let trap of func.traps) {
            this.writeLn(`try: ${trap.tries.map((v) => v.label).join(',')}`);
            this.writeLn(`catch: ${trap.catches.map((v) => v.label).join(',')}`);
            this.writeLn('');
        }
        const filePath = path.join(Abc2Text.outdir, `${func.name.replace(/[<>*]/g, '_')}_${num}.txt`);

        fs.mkdirSync(Abc2Text.outdir, { recursive: true });
        try {
            fs.writeFileSync(filePath, this.text);
        } catch (e) {
            console.log(e);
        }
    }
}