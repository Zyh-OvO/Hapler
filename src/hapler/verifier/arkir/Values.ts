import { Dispatch, Dispatcher, type StmtInit, type ValueInit } from '../../../pass/Dispatcher';
import { FallAction, MethodCtx } from '../../../pass/Pass';
import { AbsInvokeVerifier } from './Exprs';
import { AbstractInvokeExpr } from '../../../core/base/Expr';
import { ArkMethod } from '../../../core/model/ArkMethod';

export class ArkVerifier extends Dispatcher {
    private static readonly stmtsHolder: StmtInit[] = [];
    private static readonly valuesHolder: ValueInit[] = [];
    private static dispatchHolder?: Dispatch;

    constructor(ctx: MethodCtx) {
        super(ctx, ArkVerifier.getDispatch());
        this.fallAction = FallAction.Continue;
    }

    static getDispatch(): Dispatch {
        if (ArkVerifier.dispatchHolder) {
            return ArkVerifier.dispatchHolder;
        }
        ArkVerifier.dispatchHolder = new Dispatch(this.stmtsHolder, this.valuesHolder);
        return ArkVerifier.dispatchHolder;
    }

    static stmt(init: StmtInit): void {
    }

    static value(init: ValueInit): void {
        this.valuesHolder.push([AbstractInvokeExpr, (v: AbstractInvokeExpr, ctx: MethodCtx, mtd: ArkMethod): void => {
            AbsInvokeVerifier.INSTANCE.run(v, ctx, mtd);
        }]);
    }
}