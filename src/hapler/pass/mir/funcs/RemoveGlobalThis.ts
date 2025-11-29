import { MirCall, MirCopy, MirGet, MirMeta, MirSet, MirStr, MirVar } from '../../../model/mir/Mir';
import { MirFunc } from '../../../model/mir/MirFunc';
import { DebugAsserts } from '../../../utils/DebugAsserts';
import { MirFuncPass, MirFuncPassCtx } from '../FuncPass';
import { GlobalCtx } from '../../../builder/mir/ModuleBuilder';

/*
 * This pass remove globalThis instincts which take it as global variable directly.
 *
 * For example:
 * before remove:
 * globalThis['storageKey'] = 2;
 * a = globalThis['storageKey'];
 * After remove:
 * storageKey = 2;
 * a = storageKey;
 *
 * Only do for key which is string literal, and keep the globalThis stmt for key which is a value from param, return value and so on.
 * a = 'abc'
 * globalThis[a] = 2;
 */
export class RemoveGlobalThis implements MirFuncPass {
    get name(): string {
        return 'delete GlobalThis';
    }

    run(t: MirFunc, ctx: MirFuncPassCtx): void {
        const globalSyms = ctx.args.get(GlobalCtx)!;
        for (let block of t.blocks) {
            for (let stmt of block.stmts()) {
                if (stmt instanceof MirGet) {
                    if (stmt.obj() === MirMeta.GLOBAL) {
                        // TODO: 需要增加对模块级的Global变量的新增或修改的操作
                        let key = stmt.key();
                        if (key instanceof MirStr) {
                            // The key is string literal
                            let keyVar = globalSyms.getSym(key.value);
                            stmt.replaceUsers(keyVar);
                            stmt.block!.remove(stmt);
                            // stmt.block!.replaceStmt(stmt, keyVar);
                        } else if (key instanceof MirCall || key instanceof MirVar || key instanceof MirGet) {
                            // The key is the return value of a function call, which is MirCall
                            // The key is the param which is MirVar, also the param may be stored with LexVar and then get with MirLexVar
                            // The key is like this.a, which is MirGet
                            continue;
                        } else {
                            DebugAsserts.assert(false, 'RemoveGlobalThis need to handle new kind of key');
                        }
                    }
                } else if (stmt instanceof MirSet) {
                    let key = stmt.key();
                    if (stmt.obj() === MirMeta.GLOBAL) {
                        if (key instanceof MirStr) {
                            // 直接通过字符串作为键值访问Global对象
                            let keyVar = globalSyms.getSym(key.value);
                            stmt.replaceUsers(keyVar);
                            stmt.block!.insertAfter(stmt, new MirCopy(keyVar, stmt.value()));
                            stmt.block!.remove(stmt);
                            // stmt.block!.replaceStmt(stmt, keyVar);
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
}
