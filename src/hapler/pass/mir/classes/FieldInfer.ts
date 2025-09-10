import { MirGet, MirSet, MirStr } from "../../../model/mir/Mir";
import { MirClass } from "../../../model/mir/MirClass";
import { MirFunc } from "../../../model/mir/MirFunc";
import { MirContextSymbol } from "../../../model/mir/MirOp";
import { MirClassPass, MirClassPassCtx } from "../ClassPass";

export class FieldInfer implements MirClassPass<void> {
    name = "FieldInfer";

    run(mirClass: MirClass, ctx: MirClassPassCtx) {
        let allFuncs: MirFunc[] = mirClass.instMethods.map((v) => v.func);
        allFuncs.push(mirClass.ctor);
        for (const mirFunc of allFuncs) {
            let thisCtx = mirFunc.mirContexts.get(MirContextSymbol.This)!;
            for (const use of thisCtx.users()) {
                if (use) {
                    const user = use.user;
                    if (user instanceof MirSet) {
                        let mirSet = user as MirSet;
                        if (mirSet.obj() === thisCtx && mirSet.key() instanceof MirStr) {
                            let mirVar = mirSet.key() as MirStr;
                            let name = mirVar.value;
                            if (!mirClass.instFields.find(f => f.name == name)) {
                                mirClass.addInstField(name);
                            }
                        }
                    }
                    if (user instanceof MirGet) {
                        let mirGet = user as MirGet;
                        if (mirGet.obj() === thisCtx && mirGet.key() instanceof MirStr) {
                            let mirVar = mirGet.key() as MirStr;
                            let name = mirVar.value;
                            if (!mirClass.instFields.find(f => f.name == name)) {
                                mirClass.addInstField(name);
                            }
                        }
                    }
                }
            }
        }
        for (const mirFunc of mirClass.statMethods) {
            let thisCtx = mirFunc.func.mirContexts.get(MirContextSymbol.This)!;
            for (const use of thisCtx.users()) {
                if (use) {
                    const user = use.user;
                    if (user instanceof MirSet) {
                        let mirSet = user as MirSet;
                        if (mirSet.obj() === thisCtx && mirSet.key() instanceof MirStr) {
                            let mirVar = mirSet.key() as MirStr;
                            let name = mirVar.value;
                            if (!mirClass.statFields.find(f => f.name == name)) {
                                mirClass.addStatField(name);
                            }
                        }
                    }
                    if (user instanceof MirGet) {
                        let mirGet = user as MirGet;
                        if (mirGet.obj() === thisCtx && mirGet.key() instanceof MirStr) {
                            let mirVar = mirGet.key() as MirStr;
                            let name = mirVar.value;
                            if (!mirClass.statFields.find(f => f.name == name)) {
                                mirClass.addStatField(name);
                            }
                        }
                    }
                }
            }
        }

        // delete static field which has get or set methods, and only keep the methods
        for (const mirFunc of mirClass.statMethods) {
            for (const mirField of mirClass.statFields) {
                if (mirFunc.name == mirField.name) {
                    mirClass.statFields = mirClass.statFields.filter(f => f.name != mirField.name);
                }
            }
        }
        // delete instance field which has get or set methods, and only keep the methods
        for (const mirFunc of mirClass.instMethods) {
            for (const mirField of mirClass.instFields) {
                if (mirFunc.name == mirField.name) {
                    mirClass.instFields = mirClass.instFields.filter(f => f.name != mirField.name);
                }
            }
        }
    }

}