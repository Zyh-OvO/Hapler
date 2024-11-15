import { MirFunc } from "../../../model/mir/MirFunc";
import { MirFmt, MirStmt } from "../../../model/mir/Mir";
import { MirFuncPass } from "../FuncPass";
import Logger, { LOG_MODULE_TYPE } from '../../../utils/logger';

const logger = Logger.getLogger(LOG_MODULE_TYPE.ABC2ARKIR, 'Mir2Text');

class CacheFmt implements MirFmt {
    nodes: Set<MirStmt> = new Set();
    lines: string[] = []
    format(unit: MirStmt): string {
        if (!this.nodes.has(unit)) {
            this.nodes.add(unit);
            let s = unit.format(this);
            this.lines.push(`$n${unit.id()} -> ${s}`);
        }
        return `$n${unit.id()}`;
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
        for (let block of t.blocks) {
            insts.push(`:${block.label}`)
            for (let inst of block.stmts()) {
                // console.log(inst);
                let ins = fmt.format(inst as MirStmt);
                // insts.push(`${fmt.id(inst as MirStmt)}:${ins}`)
            }
            insts.push(...fmt.take());
        }
        // console.log(insts);
        logger.info(insts);
        return insts
    }
}