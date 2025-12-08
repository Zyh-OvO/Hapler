import { MirFunc, MirTrap } from '../../../model/mir/MirFunc';
import { MirFmt, MirStmt, MirValue } from '../../../model/mir/Mir';
import { MirFuncPass, MirFuncPassCtx } from '../FuncPass';
import Logger, { LOG_MODULE_TYPE } from '../../../../utils/logger';
import { DebugAsserts } from '../../../utils/DebugAsserts';
import { MirBlock } from '../../../model/mir/MirBlock';
import fs from 'fs';
import path from 'path';

const logger = Logger.getLogger(LOG_MODULE_TYPE.HAPLER, 'Mir2Dot');

export class CacheFmt implements MirFmt {
    nodes: Set<MirStmt> = new Set();
    lines: string[] = [];

    format(unit: MirStmt): string {
        if (unit instanceof MirValue) {
            return unit.format(this);
        }
        return `%${unit.id()}`;
    }

    stmt(unit: MirStmt): string {
        let s = unit.format(this);
        return s;
    }

    id(unit: MirStmt): number {
        return unit.id();
    }
}

export class DotCount {
    public num: number;

    constructor() {
        this.num = 0;
    }
}

export class Mir2Dot implements MirFuncPass<void> {
    static outdir: string = './dots/mir/';

    dot: string = '';
    dent: number = 0;
    fmt: CacheFmt = new CacheFmt();
    cache: Set<MirStmt> = new Set<MirStmt>();

    constructor() {
    }

    get name(): string {
        return 'mir nodes to dot';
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

    run(func: MirFunc, ctx: MirFuncPassCtx): void {
        // let fmt = new CacheFmt();
        if (!ctx.args.has(DotCount)) {
            ctx.args.set(DotCount, new DotCount());
        }
        let counter = ctx.args.get(DotCount)!;
        let num = counter.num++;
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
        const filePath = path.join(Mir2Dot.outdir, `${func.name.replace(/[<>*]/g, '_')}_${num}.dot`);

        fs.mkdirSync(Mir2Dot.outdir, { recursive: true });
        try {
            fs.writeFileSync(filePath, this.dot);
        } catch (e) {
            console.log(e);
        }
    }

    block(b: MirBlock): void {
        this.writeln();
        this.dot += `b${b.label} [`;
        this.indent();
        this.dot += `label = "{`;
        this.indent();
        this.dot += `${b.label} | `;
        this.writeln();
        this.dot += `{`;
        this.indent();
        let stmts: string[] = [];
        let nodes: string[] = [];
        for (const n of b.stmts()) {
            const stmt = n as MirStmt;
            let stmtStr = this.node(stmt);
            stmts.push(stmtStr);
            nodes.push(`%${stmt.id()}`);
            // for (let use of uses) {
            //     this.dot += `n${stmt.id()} -> n${use.id()}`;
            //     this.writeln();
            // }
        }
        this.dot += `{ ${nodes.join('|')} }`;
        this.writeln();
        this.dot += `| {`;
        let first = true;
        for (const stmt of stmts) {
            this.dot += `${first}"":"|"} ${stmt}`;
            this.writeln();
            first = false;
        }
        this.dot += `}`;
        this.dedent();
        this.dot += `}`;
        // let labelStr = `{ ${b.label} | ${stmts.join('|')}}`.replaceAll('"', '\\"');
        // this.dot += `${labelStr}`;
        this.dedent();
        this.dot += `}"]`;
        this.dedent();
        for (let n of b.nexts) {
            this.dot += `b${b.label} -> b${n.label}`;
            this.writeln();
        }
    }

    node(stmt: MirStmt): string {
        let uses: MirStmt[] = [];
        let useStrs: string[] = [];
        for (let use of stmt.uses()) {
            if (!(use instanceof MirValue)) {
                uses.push(use);
                useStrs.push(`%${use.id()}`);
            } else {
                useStrs.push(`${this.fmt.stmt(use)}`);
            }
        }
        let stmtStr = `{ ${this.fmt.stmt(stmt)} | ${useStrs.join('|')}}`.replaceAll('"', '\\"');
        return stmtStr;
    }

    trap(t: MirTrap): void {
        let tb = t.tries[0];
        let cb = t.catches[0];
        this.dot += `b${tb?.label} -> b${cb?.label} [ color="red" style=dashed ]`;
    }
}