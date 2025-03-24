import { MirGet, MirMeta } from "../../../model/mir/Mir";
import { MirFunc } from "../../../model/mir/MirFunc";
import { MirFuncPass, MirFuncPassCtx } from "../FuncPass";

export class RemoveGlobalThis implements MirFuncPass {
    get name(): string {
        return "delete GlobalThis";
    }

    run(t: MirFunc, ctx: MirFuncPassCtx): void {
        const globalThis = MirMeta.GLOBAL;
        for (let unit of globalThis.users()) {
            if (unit) {
                let user = unit.user;
                if (user instanceof MirGet) {
                    let key = user.key();
                    user.replaceUsers(key);
                    if(!user.block) {
                        let a = 1;
                    }
                    user.block!.replaceStmt(user, key);
                }
            }
        }
    }
}