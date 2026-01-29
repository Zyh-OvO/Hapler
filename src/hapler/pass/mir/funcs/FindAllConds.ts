import { MirCond } from '../../../model/mir/Mir';
import { MirFunc } from '../../../model/mir/MirFunc';
import { MirFuncArg, MirFuncPass, MirFuncCtx } from '../FuncPass';

export class MirCondSet implements MirFuncArg {
    private mirConds_: Set<MirCond>;

    constructor() {
        this.mirConds_ = new Set();
    }

    add(cond: MirCond) {
        this.mirConds_.add(cond);
    }

    get mirConds(): Set<MirCond> {
        return this.mirConds_;
    }
}

export class FindAllConds implements MirFuncPass<void, MirCondSet> {
    get name(): string {
        return 'find all MirCond in func';
    }

    run(t: MirFunc): MirCondSet {
        let mirConds = new MirCondSet();
        for (let block of t.blocks) {
            let lastStmt = block.last();
            if (lastStmt instanceof MirCond) {
                mirConds.add(lastStmt);
            }
        }
        return mirConds;
    }

    pipe(obj: MirFunc, ctx: MirFuncCtx): void {
        let mirConds = this.run(obj);
        ctx.args.set(MirCondSet, mirConds);
    }
}