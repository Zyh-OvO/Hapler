import { MirBin, MirGet, MirInstinct, MirMeta, MirObject, MirStmt, MirStr, MirVar } from '../../../model/mir/Mir';
import { MirFunc } from "../../../model/mir/MirFunc";
import { MirBinOp, MirInstinctOp } from "../../../model/mir/MirOp";
import { Asserts } from "../../../utils/Asserts";
import { DebugAsserts } from "../../../utils/DebugAsserts";
import { MirFuncPass, MirFuncPassCtx } from "../FuncPass";
import { InstinctSet } from "./FindAllInstincts";

/*
* This pass finishes object operation instincts.
*
* for example:
* CreateObjectWithExcludedKeys(obj, key1, key2, ...) => newObj
* CopyDataProperties(tarObj, srcObj) => newObj
* ToPropertyKey(origin) => key
*/

export class ObjectOperation implements MirFuncPass {
    get name(): string {
        return "finish object operation";
    }

    run(t: MirFunc, ctx: MirFuncPassCtx): void {
        let instincts = ctx.args.get(InstinctSet);
        if (!instincts) {
            DebugAsserts.assert(false, `must have instincts ctx parameter`);
            return;
        }
        let creates: MirInstinct[] = instincts.get(MirInstinctOp.CreateObjectWithExcludedKeys);
        let copys: MirInstinct[] = instincts.get(MirInstinctOp.CopyDataProperties);
        let toKeys: MirInstinct[] = instincts.get(MirInstinctOp.ToPropertyKey);

        // todo: finish object operation
        for (let create of creates) {
            let originObj: MirObject = create.useAt(0) as MirObject;
            let excludes: MirStr[] = [];
            let counter = 0;
            for (let use of create.uses()) {
                if (counter++ === 0) {
                    continue;
                }
                DebugAsserts.assert(use instanceof MirStr, `must be MirStr`);
                excludes.push(use as MirStr);
            }
            let properties = originObj.properties();
            for (let exclude of excludes) {
                properties.delete(exclude.value);
            }
            let kvArray: MirStmt[] = [];
            for (let [key, value] of properties) {
                kvArray.push(new MirStr(key), value);
            }
            let newObj = new MirObject(kvArray);
            create.replaceUsers(newObj);
            create.block!.replaceStmt(create, newObj);
        }

        for (let copy of copys) {
            let tarObj = copy.useAt(0);
            DebugAsserts.assert(tarObj instanceof MirObject, `target of CopyDataProperties must be MirObject`);
            let tarProperties = (tarObj as MirObject).properties();
            let srcObj = copy.useAt(1);
            if (srcObj instanceof MirObject) {
                let srcProperties = srcObj.properties();
                for (let [key, value] of srcProperties) {
                    tarProperties.set(key, value);
                }
            } else if (srcObj instanceof MirVar || srcObj instanceof MirGet) {
                // TODO: 需要根据出现的app进行分析并处理
                continue;
            } else {
                DebugAsserts.assert(false, 'src of CopyDataProperties must be MirObject, MirVar or MirGet');
            }
            let kvArray: MirStmt[] = [];
            for (let [key, value] of tarProperties) {
                kvArray.push(new MirStr(key), value);
            }
            let newObj = new MirObject(kvArray);
            copy.replaceUsers(newObj);
            copy.block!.replaceStmt(copy, newObj);
        }

        for (let toKey of toKeys) {
            let origin: MirStmt = toKey.useAt(0);
            toKey.replaceUsers(origin);
            toKey.block!.remove(toKey);
            //todo: finish to property key
            Asserts.pass("finish to property key");
        }


    }
}