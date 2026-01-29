import fs from 'fs';
import path from 'path';
import { AbcBlock } from '../../model/abc/AbcBlock';
import { AbcFunc } from '../../model/abc/AbcFunc';
import { AbcTrap } from '../../model/abc/AbcTrap';
import { DebugAsserts } from '../../utils/DebugAsserts';
import { AbcFuncCtx, AbcFuncPass } from './AbcFuncPass';
import Logger, { LOG_MODULE_TYPE } from '../../../utils/logger';

const logger = Logger.getLogger(LOG_MODULE_TYPE.HAPLER, 'Abc2Dot');

export class DotCount {
    public num: number;

    constructor() {
        this.num = 0;
    }
}

export class Abc2Dot implements AbcFuncPass {
    static outdir: string = './dots/abc/dot';

    dot: string = '';
    dent: number = 0;

    constructor() {
    }

    get name(): string {
        return 'abc nodes to dot';
    }

    writeln(): void {
        this.dot += '\n';
        this.dot += ' '.repeat(this.dent * 2);
    }

    indent(): void {
        this.dent++;
        this.writeln();
    }

    dedent(): void {
        this.dent--;
        DebugAsserts.assert(this.dent >= 0, 'dent should not be negative');
        this.writeln();
    }

    run(func: AbcFunc): void {
        let num = 0;
        this.dot += `digraph G {`;
        this.indent();
        this.dot += `node [shape=record]`;
        this.writeln();

        for (const block of func.blocks) {
            this.block(block);
        }

        for (const trap of func.traps) {
            this.trap(trap);
        }

        this.dedent();
        this.dot += `}`;
        const filePath = path.join(Abc2Dot.outdir, `${func.name.replace(/[<>*]/g, '_')}_${num}.dot`);

        fs.mkdirSync(Abc2Dot.outdir, { recursive: true });
        try {
            fs.writeFileSync(filePath, this.dot);
        } catch (e) {
            console.log(e);
        }
    }

    block(b: AbcBlock): void {
        this.writeln();
        this.dot += `b${b.label} [`;
        this.indent();
        this.dot += `label = "{`;
        this.indent();
        this.dot += `${b.label} `;
        this.writeln();
        let stmts: string[] = [];
        for (const stmt of b.insts) {
            stmts.push(stmt.toString().replaceAll('"', '\\"'));
        }
        for (const stmt of stmts) {
            this.dot += `| ${stmt}`;
            this.writeln();
        }
        this.dedent();
        this.dot += `}"]`;
        this.dedent();
        for (let n of b.nexts) {
            this.dot += `b${b.label} -> b${n.label}`;
            this.writeln();
        }
    }

    trap(t: AbcTrap): void {
        let tb = t.tries[0];
        let cb = t.catches[0];
        this.dot += `b${tb?.label} -> b${cb?.label} [ color="red" style=dashed ]`;
    }

    pipe(obj: AbcFunc, ctx: AbcFuncCtx) {
        this.run(obj);
    }
}