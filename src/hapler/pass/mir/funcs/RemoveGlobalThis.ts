import { MirGet, MirMeta } from "../../../model/mir/Mir";
import { MirFunc } from "../../../model/mir/MirFunc";
import { MirFuncPass, MirFuncPassCtx } from "../FuncPass";

export class RemoveGlobalThis implements MirFuncPass {
    get name(): string {
        return "delete GlobalThis";
    }

    run(t: MirFunc, ctx: MirFuncPassCtx): void {
        for (let block of t.blocks) {
            for (let stmt of block.stmts()) {
                if (stmt instanceof MirGet) {
                    if (stmt.obj() === MirMeta.GLOBAL) {
                        let key = stmt.key();
                        stmt.replaceUsers(key);
                        stmt.block!.replaceStmt(stmt, key);
                    }
                }
            }
        }
        // const globalThis = MirMeta.GLOBAL;
        // for (let unit of globalThis.users()) {
        //     if (unit) {
        //         let user = unit.user;
        //         if (user instanceof MirGet) {
        //             let key = user.key();
        //             user.replaceUsers(key);
        //             user.block!.replaceStmt(user, key);
        //             user.remove();
        //         }
        //     }
        // }
    }
}