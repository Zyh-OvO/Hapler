import { MirAccessor, MirDefClass, MirDefFunc, MirGet, MirMeta, MirSet, MirStmt, MirStr } from "../../../model/mir/Mir";
import { MirFunc } from "../../../model/mir/MirFunc";
import { DebugAsserts } from "../../../utils/DebugAsserts";
import { MirFuncPass, MirFuncPassCtx } from "../FuncPass";

import Logger, { LOG_MODULE_TYPE } from '../../../../utils/logger';
import { MirMethodType } from "../../../model/mir/MirClass";

const logger = Logger.getLogger(LOG_MODULE_TYPE.HAPLER, 'ReachDef');

export class ClassDefineArg {
    private classDefines_: MirDefClass[];

    constructor() {
        this.classDefines_ = [];
    }

    add(c: MirDefClass) {
        this.classDefines.push(c);
    }

    get classDefines(): MirDefClass[] {
        return this.classDefines_;
    }
}

export class ClassDefine implements MirFuncPass {
    get name(): string {
        return "detach local used stmts";
    }

    private findStaticMethod(c: MirDefClass, t: MirFunc) {
        for (let unit of c.users()) {
            if (unit) {
                let user = unit.user;
                if (user instanceof MirSet) {
                    let obj = user.obj() as MirDefClass;
                    DebugAsserts.assert(obj === c, "mirset's obj must be c");
                    let key = user.key() as MirStr;

                    DebugAsserts.assert(key instanceof MirStr, "mirset's key must be a mirstr");
                    let name: string = key.value;

                    let func = user.value() as MirDefFunc;
                    DebugAsserts.assert(func instanceof MirDefFunc, "mirset's value must be a mirdeffunc");

                    c.mirClass.addStatMethod(func.mirFunc, MirMethodType.Function, name);
                    if (user.block) {
                        user.block.remove(user);
                    };
                    if (func && func.block && func.hasNoUser()) {
                        let idx = t.subFuncs.findIndex((f) => f === func);
                        if (idx >= 0) {
                            t.subFuncs.splice(idx, 1);
                        }
                        func.block.remove(func);
                    }
                }
            }

        }
    }

    private findInstanceMethod(c: MirDefClass, t: MirFunc) {
        let prototypes: MirGet[] = [];
        for (let unit of c.users()) {
            if (unit) {
                let user = unit.user;
                if (user instanceof MirGet) {
                    let obj = user.obj();
                    let key = user.key() as MirStr;
                    DebugAsserts.assert(key instanceof MirStr, "mirget key must be a mirstr");
                    if (obj === c && key.value === "prototype") {
                        prototypes.push(user);
                    }
                }
            }
        }


        for (let p of prototypes) {
            logger.info(`prototype ${p.id()}`);
            for (let unit of p.users()) {
                if (unit) {
                    let user = unit.user as MirStmt;
                    logger.info(`prototype user ${user.id()}`);
                    if (user instanceof MirAccessor) {
                        let target: MirGet = user.obj as MirGet;
                        DebugAsserts.assert(target === p, "mirAccessor target must be prototype");
                        let key: MirStr = user.key as MirStr;
                        let getter = (user.getter === MirMeta.UNDEFINED ? undefined : user.getter as MirDefFunc);
                        let setter = (user.setter === MirMeta.UNDEFINED ? undefined : user.setter as MirDefFunc);
                        if (getter) c.mirClass.addInstMethod(getter.mirFunc, MirMethodType.Getter, key.value);
                        if (setter) c.mirClass.addInstMethod(setter.mirFunc, MirMethodType.Setter, key.value);
                        if (user.block) {
                            user.block.remove(user);
                        };
                        if (getter && getter.block && getter.hasNoUser()) {
                            let idx = t.subFuncs.findIndex((f) => f === getter);
                            if (idx >= 0) {
                                t.subFuncs.splice(idx, 1);
                            }
                            getter.block.remove(getter);
                        }
                        if (setter && setter.block && setter.hasNoUser()) {
                            let idx = t.subFuncs.findIndex((f) => f === setter);
                            if (idx >= 0) {
                                t.subFuncs.splice(idx, 1);
                            }
                            setter.block.remove(setter);
                        }
                    } else if (user instanceof MirSet) {
                        let target: MirGet = user.obj() as MirGet;
                        DebugAsserts.assert(target === p, "mirSet target must be prototype");
                        let key: MirStr = user.key() as MirStr;
                        let func: MirDefFunc = user.value() as MirDefFunc;
                        c.mirClass.addInstMethod(func.mirFunc, MirMethodType.Function, key.value);
                        if (user.block) {
                            user.block.remove(user);
                        };
                        if (func && func.block && func.hasNoUser()) {
                            let idx = t.subFuncs.findIndex((f) => f === func);
                            if (idx >= 0) {
                                t.subFuncs.splice(idx, 1);
                            }
                            func.block.remove(func);
                        }
                    }
                }
            }
            if (p.hasNoUser()) {
                p.delete();
            }
        }
    }

    run(t: MirFunc, mgr: MirFuncPassCtx): void {
        let classDefineArg = mgr.args.take(ClassDefineArg);
        if (!classDefineArg) {
            classDefineArg = new ClassDefineArg();
            for (let block of t.blocks) {
                for (let inst of block.stmts()) {
                    if (inst instanceof MirDefClass) {
                        classDefineArg.add(inst);
                    }
                }
            }
        }
        for (let c of classDefineArg.classDefines) {
            this.findInstanceMethod(c, t);
            this.findStaticMethod(c, t);
        }
    }
}