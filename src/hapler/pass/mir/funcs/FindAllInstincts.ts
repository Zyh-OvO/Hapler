import { VisitMirFunc } from '../../../common/mir/VisitMirFunc';
import { MirInstinct } from '../../../model/mir/Mir';
import { MirFunc } from '../../../model/mir/MirFunc';
import { MirInstinctOp } from '../../../model/mir/MirOp';
import { MirFuncArg, MirFuncPass, MirFuncCtx } from '../FuncPass';

export class InstinctSet implements MirFuncArg {
    private instincts_: Map<MirInstinctOp, MirInstinct[]>;

    constructor() {
        this.instincts_ = new Map();
    }

    add(instinct: MirInstinct) {
        let op = instinct.name;
        if (!this.instincts_.has(op)) {
            this.instincts_.set(op, []);
        }
        this.instincts_.get(op)!.push(instinct);
    }

    get(op: MirInstinctOp): MirInstinct[] {
        return this.instincts_.get(op) || [];
    }
}

export class FindAllInstincts implements MirFuncPass<void, InstinctSet> {
    get name(): string {
        return 'find all instincts in func';
    }

    run(func: MirFunc): InstinctSet {
        // Implementation without ctx parameter for pipe method
        let instincts = new InstinctSet();
        VisitMirFunc.visitAll(func, (stmt) => {
            if (stmt instanceof MirInstinct) {
                instincts.add(stmt);
            }
        });
        return instincts;
    }

    pipe(obj: MirFunc, ctx: MirFuncCtx): void {
        let instincts = this.run(obj);
        ctx.args.set(InstinctSet, instincts);
    }
}