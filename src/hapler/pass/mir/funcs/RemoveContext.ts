import { MirContext, MirCopy } from "../../../model/mir/Mir";
import { MirFunc } from "../../../model/mir/MirFunc";
import { MirContextSymbol } from "../../../model/mir/MirOp";
import { MirFuncPass, MirFuncCtx } from "../FuncPass";

export class RemoveContext implements MirFuncPass<void> {
    get name(): string {
        return "delete context";
    }

    run(func: MirFunc): void {
        let ctxSymbols = [
            MirContextSymbol.This,
            MirContextSymbol.NewTarget
        ]

        let allContexts: MirContext[] = [];
        for (let ctxSymbol of ctxSymbols) {
            let ctx = func.mirContexts.get(ctxSymbol);
            if (ctx) {
                allContexts.push(ctx);
            }
        }

        for (let ctx of allContexts) {
            if (ctx.userNum() === 1) {
                let user = Array.from(ctx.users())[0]!.user;
                if (user instanceof MirCopy) {
                    let to = user.to();
                    if (to.userNum() === 1) {
                        user.block!.remove(user);
                    }
                }
            }
        }

    }

    pipe(obj: MirFunc, ctx: MirFuncCtx): void {
        this.run(obj);
    }
}