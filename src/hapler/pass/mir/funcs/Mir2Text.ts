import { MirFunc } from "../../../model/mir/MirFunc";
import { MirFmt, MirStmt } from "../../../model/mir/Mir";
import { MirFuncPass, MirFuncCtx } from "../FuncPass";
import Logger, { LOG_MODULE_TYPE } from '../../../../utils/logger';

const logger = Logger.getLogger(LOG_MODULE_TYPE.HAPLER, 'Mir2Text');

export class CacheFmt implements MirFmt {
    nodes: Set<MirStmt> = new Set();
    lines: string[] = []
    format(unit: MirStmt): string {
        if (!this.nodes.has(unit) && !unit.block) {
            this.nodes.add(unit);
            let s = unit.format(this);
            this.lines.push(`  %${unit.id()} -> ${s}`);
        }
        return `%${unit.id()}`;
    }
    stmt(unit: MirStmt): string {
        let s = unit.format(this);
        return `> %${unit.id()} -> ${s}`;
    }
    id(unit: MirStmt): number {
        return unit.id()
    }
    take(): string[] {
        let s = this.lines;
        this.lines = [];
        return s;
    }
}

export class Mir2Text implements MirFuncPass<string[]> {
    constructor() {
    }

    get name(): string {
        return "mir nodes to string";
    }

    run(t: MirFunc): string[] {
        let fmt = new CacheFmt();
        let insts = [];
        logger.debug(`Function: ${t.name}`);
        for (let block of t.blocks) {
            insts.push(`:${block.label}`)
            for (let inst of block.stmts()) {
                let ins = fmt.stmt(inst as MirStmt);
                fmt.lines.push(ins);
            }
            insts.push(...fmt.take());
        }
        logger.debug(insts);
        return insts
    }

    pipe(obj: MirFunc, ctx: MirFuncCtx): void {
        this.run(obj);
    }
}