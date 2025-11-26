import { SummaryReporter, ValueValidator } from '../../../pass/validators/Validator';
import { AbstractInvokeExpr } from '../../../core/base/Expr';
import { Value } from '../../../core/base/Value';
import { Local } from '../../../core/base/Local';
import { Constant } from '../../../core/base/Constant';

export class AbsInvokeVerifier extends ValueValidator<AbstractInvokeExpr> {
    static readonly INSTANCE = new AbsInvokeVerifier();

    validate(value: AbstractInvokeExpr, ctx: SummaryReporter): void {
        value.getArgs().forEach((arg, i) => {
            this.checkArg(arg, i, ctx);
        });
    }

    checkArg(arg: Value, index: number, ctx: SummaryReporter): void {
        if (!((arg instanceof Local) || (arg instanceof Constant))) {
            ctx.error(`arg ${index} is not local or constant`);
        }
    }
}