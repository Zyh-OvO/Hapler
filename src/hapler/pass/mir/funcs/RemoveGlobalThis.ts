import { MirGet, MirLexVar, MirMeta, MirStr, MirVar } from '../../../model/mir/Mir';
import { MirFunc } from "../../../model/mir/MirFunc";
import { MirContextSymbol } from "../../../model/mir/MirOp";
import { DebugAsserts } from "../../../utils/DebugAsserts";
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
                        if (key instanceof MirStr) {
                            let keyVar = new MirVar(key.value);
                            stmt.replaceUsers(keyVar);
                            stmt.block!.remove(stmt);
                            // stmt.block!.replaceStmt(stmt, keyVar);
                        } else if (key instanceof MirLexVar || key instanceof MirVar) {
                            continue;
                        } else {
                            DebugAsserts.assert(false, "key must be MirStr, MirLexVar or MirVar");
                        }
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