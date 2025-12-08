import {
    MirCall,
    MirGet,
    MirInstinct,
    MirObject,
    MirStmt,
    MirStr,
    MirBin,
    MirVar,
    MirNew,
} from '../../../model/mir/Mir';
import { MirFunc } from '../../../model/mir/MirFunc';
import { MirBinOp, MirInstinctOp } from '../../../model/mir/MirOp';
import { Asserts } from '../../../utils/Asserts';
import { DebugAsserts } from '../../../utils/DebugAsserts';
import { MirFuncPass, MirFuncPassCtx } from '../FuncPass';
import { InstinctSet } from './FindAllInstincts';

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
        return 'finish object operation';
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
            const obj = create.useAt(0);
            if (obj instanceof MirObject) {
                // DebugAsserts.assert(create.useAt(0) instanceof MirObject, 'ObjectOperation origin obj must be MirObject');
                this.excludeObj(create, obj);
            } else {
                // TODO: if obj is not mirobject, how to translate it
                this.spreadObj(create, obj);
            }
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
            } else if (srcObj instanceof MirGet || srcObj instanceof MirVar || srcObj instanceof MirCall) {
                // TODO: 对于这些类型的srcObj需要增加处理，可以在此处或者转成ArkIR时处理
                // 对类似源码let a = { ...this.a } 的解构拷贝，srcObj为this.a的获取，指令为ldobjbyname 0x4，"a"，即MirGet
                // 对类似源码let a = { ...param1 } 的解构拷贝，srcObj为函数入参的获取，指令为lda a3，即MirVar
                // 对类似源码let a = { ...getobj() } 的解构拷贝，srcObj为函数调用返回值的获取，指令为callthis1 0x9, v5, v7，即MirCallThis，callargs3 0x2, a3, v1, a4，即MirCall
                continue;
            } else if (srcObj instanceof MirInstinct || srcObj instanceof MirNew) {
                // TODO: fix instinct exclude
                continue;
            } else {
                DebugAsserts.assert(false, `ObjectOperation need to handle new kind of CopyDataProperties src. ${srcObj.constructor.name}`);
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
            Asserts.pass('finish to property key');
        }
    }

    spreadObj(create: MirStmt, obj: MirStmt) {
        let excludes: MirStr[] = [];
        let counter = 0;
        for (let use of create.uses()) {
            if (counter++ === 0) {
                continue;
            }
            DebugAsserts.assert(use instanceof MirStr, `ObjectOperation origin excludes value must be MirStr`);
            excludes.push(use as MirStr);
        }
        // TODO: support spread in mirobject
        // let kvArray: MirStmt[] = [];
        // let newObj = new MirObject(kvArray);
        // create.replaceUsers(newObj);
        // create.block!.replaceStmt(create, newObj);
    }

    excludeObj(create: MirStmt, originObj: MirObject): void {
        const exclude_strs: MirStr[] = [];
        const exclude_values: MirStmt[] = [];
        for (let use of create.userList().slice(1)) {
            if (use instanceof MirStr) {
                // DebugAsserts.assert(use instanceof MirStr, `ObjectOperation origin excludes value must be MirStr`);
                exclude_strs.push(use as MirStr);
            } else {
                exclude_values.push(use);
            }
        }
        let properties = originObj.properties();
        for (let exclude of exclude_strs) {
            properties.delete(exclude.value);
        }
        let kvArray: MirStmt[] = [];
        for (let [key, value] of properties) {
            kvArray.push(new MirStr(key), value);
        }
        let newObj = new MirObject(kvArray);
        create.replaceUsers(newObj);
        create.block!.replaceStmt(create, newObj);
        // todo: wait for arkir support
        exclude_values.reverse();
        const block = newObj.block!;
        for (let exclude of exclude_values) {
            block.insertAfter(newObj, new MirBin(MirBinOp.Delete, newObj, exclude));
        }
    }
}
