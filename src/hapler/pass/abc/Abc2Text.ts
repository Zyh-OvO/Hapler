import { AbcFunc } from "../../model/abc/AbcFunc";
import { AbcFuncCtx, AbcFuncPass } from './AbcFuncPass';
import fs from 'fs';
import Logger, { LOG_MODULE_TYPE } from '../../../utils/logger';
import path from 'path';

const logger = Logger.getLogger(LOG_MODULE_TYPE.HAPLER, 'abc2Text');

export class Abc2Text implements AbcFuncPass {
    static outdir: string = './dots/abc/txt';
    text: string = '';

    get name(): string {
        throw new Error("Method not implemented.");
    }

    writeln(s: string): void {
        this.text += `${s}\n`;
    }

    run(func: AbcFunc): void {
        let num = 0;
        this.writeln(`Function: ${func.sign}`);
        for (let block of func.blocks) {
            this.writeln(`:${block.label}`);
            for (let inst of block.insts) {
                this.writeln(`  ${inst.toString()}`);
            }
        }
        for (let trap of func.traps) {
            this.writeln(`try: ${trap.tries.map((v) => v.label).join(',')}`);
            this.writeln(`catch: ${trap.catches.map((v) => v.label).join(',')}`);
            this.writeln('');
        }
        const filePath = path.join(Abc2Text.outdir, `${func.name.replace(/[<>*]/g, '_')}_${num}.txt`);

        fs.mkdirSync(Abc2Text.outdir, { recursive: true });
        try {
            fs.writeFileSync(filePath, this.text);
        } catch (e) {
            console.log(e);
        }
    }

    pipe(obj: AbcFunc, ctx: AbcFuncCtx) {
        this.run(obj);
    }
}