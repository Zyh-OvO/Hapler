import { MirAccessor, MirDefClass, MirDefFunc, MirGet, MirMeta, MirNum, MirSet, MirStr, MirUni } from '../../../model/mir/Mir';
import { MirFunc } from '../../../model/mir/MirFunc';
import { DebugAsserts } from '../../../utils/DebugAsserts';
import { MirFuncPass, MirFuncPassCtx } from '../FuncPass';
import Logger, { LOG_MODULE_TYPE } from '../../../../utils/logger';
import { MirMethodType } from '../../../model/mir/MirClass';
import { CacheFmt } from './Mir2Text';

const logger = Logger.getLogger(LOG_MODULE_TYPE.HAPLER, 'ClassDefine');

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
        return "class define";
    }

    private findStaticMethod(c: MirDefClass, t: MirFunc) {
        for (let user of c.userList()) {
            if (user instanceof MirSet) {
                if (user.obj() !== c) continue;

                let key = user.key() as MirStr;

                DebugAsserts.assert(key instanceof MirStr, "mirset's key must be a mirstr");
                let name: string = key.value;

                let func = user.value();
                if (func instanceof MirNum || func instanceof MirStr || func instanceof MirUni) {
                    continue;
                } else if (func instanceof MirDefFunc) {
                    c.mirClass.addStatMethod(func.mirFunc, MirMethodType.Function, name);
                    if (user.hasNoUser()) {
                        user.delete();
                    }
                    if (func.block && func.hasNoUser()) {
                        t.removeSub((func as MirDefFunc).mirFunc);
                        func.delete();
                    }
                } else {
                    // maybe object
                    // ClassA.u4 = { key: "value" }
                    // we will transform it later
                    // DebugAsserts.assert(false, "mirset's value must be a MirDefFunc/MirNum/MirStr/MinUni");
                }
            } else if (user instanceof MirDefFunc) {
                let func = user;
                c.mirClass.addStatMethod(user.mirFunc, MirMethodType.Function, user.mirFunc.name);
                if (func.block && func.hasNoUser()) {
                    t.removeSub((func as MirDefFunc).mirFunc);
                    func.delete();
                }
            } else {
                logger.info(`unexpect user ${user.format(new CacheFmt())}`);
            }
        }
    }

    private findInstanceMethod(c: MirDefClass, t: MirFunc) {
        let prototypes: MirGet[] = [];
        for (let user of c.userList()) {
            if (user instanceof MirGet) {
                let obj = user.obj();
                let key = user.key() as MirStr;
                DebugAsserts.assert(key instanceof MirStr, "mirget key must be a mirstr");
                if (obj === c && key.value === "prototype") {
                    prototypes.push(user);
                }
            }
        }

        for (let p of prototypes) {
            for (let user of p.userList()) {
                if (user instanceof MirAccessor) {
                    let target: MirGet = user.obj as MirGet;
                    DebugAsserts.assert(target === p, "mirAccessor target must be prototype");
                    let key: MirStr = user.key as MirStr;
                    let getter = (user.getter === MirMeta.UNDEFINED ? undefined : user.getter as MirDefFunc);
                    let setter = (user.setter === MirMeta.UNDEFINED ? undefined : user.setter as MirDefFunc);
                    if (getter) c.mirClass.addInstMethod(getter.mirFunc, MirMethodType.Getter, key.value);
                    if (setter) c.mirClass.addInstMethod(setter.mirFunc, MirMethodType.Setter, key.value);
                    if (user.hasNoUser()) {
                        user.delete();
                    };
                    if (getter && getter.block && getter.hasNoUser()) {
                        let idx = t.subFuncs.findIndex((f) => f === getter!.mirFunc);
                        if (idx >= 0) {
                            t.subFuncs.splice(idx, 1);
                        }
                        getter.delete();
                    }
                    if (setter && setter.block && setter.hasNoUser()) {
                        let idx = t.subFuncs.findIndex((f) => f === setter!.mirFunc);
                        if (idx >= 0) {
                            t.subFuncs.splice(idx, 1);
                        }
                        setter.delete();
                    }
                } else if (user instanceof MirSet) {
                    DebugAsserts.assert(user.obj() === p, 'MirSet target must be prototype');
                    if (user.key() instanceof MirStr) {
                        let key: MirStr = user.key() as MirStr;
                        if (user.value() instanceof MirDefFunc) {
                            let func: MirDefFunc = user.value() as MirDefFunc;
                            c.mirClass.addInstMethod(func.mirFunc, MirMethodType.Function, key.value);
                            if (user.hasNoUser()) {
                                user.delete();
                            }
                            if (func && func.block && func.hasNoUser()) {
                                let idx = t.subFuncs.findIndex((f) => f === func.mirFunc);
                                if (idx >= 0) {
                                    t.subFuncs.splice(idx, 1);
                                }
                                func.delete();
                            }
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