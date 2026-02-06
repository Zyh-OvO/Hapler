import {
    MirAccessor,
    MirDefClass,
    MirDefFunc,
    MirGet, MirGlobal,
    MirInstinct,
    MirMeta,
    MirSet,
    MirStmt,
    MirStr,
} from '../../../model/mir/Mir';
import { MirFunc } from '../../../model/mir/MirFunc';
import { DebugAsserts } from '../../../utils/DebugAsserts';
import { MirFuncPass, MirFuncCtx } from '../FuncPass';
import Logger, { LOG_MODULE_TYPE } from '../../../../utils/logger';
import { MirMethodType } from '../../../model/mir/MirClass';
import { CacheFmt } from './Mir2Text';
import { MirInstinctOp } from '../../../model/mir/MirOp';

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

export class ClassDefine implements MirFuncPass<ClassDefineArg> {
    get name(): string {
        return 'class define';
    }

    private getPropKey(prop: MirStmt) {
        let name = '';
        if (prop instanceof MirStr) {
            name = prop.value;
        } else if (prop instanceof MirInstinct && prop.name === MirInstinctOp.ToPropertyKey) {
            let value = prop.args()[0];
            if (value instanceof MirGet) {
                let obj = value.obj();
                let key = value.key();
                if (obj instanceof MirGlobal && key instanceof MirStr) {
                    name = `${obj.name}.${key.value}`;
                }
            }
        }
        return name;
    }

    private findStaticMethod(c: MirDefClass, t: MirFunc) {
        for (let user of c.userList()) {
            if (user instanceof MirSet) {
                if (user.obj() !== c) continue;
                let name = this.getPropKey(user.key());
                if (!name) {
                    continue;
                }
                let func = user.value();
                if (func instanceof MirDefFunc) {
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
                    // for stmt ClassA.u4 = { key: "value" }
                    // we will transform it later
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
                let key = user.key();
                if (obj === c && key instanceof MirStr && key.value === 'prototype') {
                    prototypes.push(user);
                }
            }
        }

        for (let p of prototypes) {
            for (let user of p.userList()) {
                if (user instanceof MirAccessor) {
                    DebugAsserts.assert(user.obj === p, 'mirAccessor target must be prototype');
                    let name = this.getPropKey(user.key);
                    if (!name) {
                        continue;
                    }
                    let getter = (user.getter === MirMeta.UNDEFINED ? undefined : user.getter);
                    let setter = (user.setter === MirMeta.UNDEFINED ? undefined : user.setter);
                    if (getter && getter instanceof MirDefFunc) c.mirClass.addInstMethod(getter.mirFunc, MirMethodType.Getter, name);
                    if (setter && setter instanceof MirDefFunc) c.mirClass.addInstMethod(setter.mirFunc, MirMethodType.Setter, name);
                    if (user.hasNoUser()) {
                        user.delete();
                    }
                    if (getter && (getter instanceof MirDefFunc) && getter.block && getter.hasNoUser()) {
                        let idx = t.subFuncs.findIndex((f) => f === (getter as MirDefFunc).mirFunc);
                        if (idx >= 0) {
                            t.subFuncs.splice(idx, 1);
                        }
                        getter.delete();
                    }
                    if (setter && (setter instanceof MirDefFunc) && setter.block && setter.hasNoUser()) {
                        let idx = t.subFuncs.findIndex((f) => f === (setter as MirDefFunc).mirFunc);
                        if (idx >= 0) {
                            t.subFuncs.splice(idx, 1);
                        }
                        setter.delete();
                    }
                } else if (user instanceof MirSet) {
                    DebugAsserts.assert(user.obj() === p, 'MirSet target must be prototype');
                    let name = this.getPropKey(user.key());
                    if (!name) {
                        continue;
                    }
                    let value = user.value();
                    if (value instanceof MirDefFunc) {
                        c.mirClass.addInstMethod(value.mirFunc, MirMethodType.Function, name);
                        if (user.hasNoUser()) {
                            user.delete();
                        }
                        if (value && value.block && value.hasNoUser()) {
                            let idx = t.subFuncs.findIndex((f) => f === (value as MirDefFunc).mirFunc);
                            if (idx >= 0) {
                                t.subFuncs.splice(idx, 1);
                            }
                            value.delete();
                        }
                    }
                }
            }
            if (p.hasNoUser()) {
                p.delete();
            }
        }
    }

    run(func: MirFunc, classDefineArg: ClassDefineArg): void {
        for (let c of classDefineArg.classDefines) {
            this.findInstanceMethod(c, func);
            this.findStaticMethod(c, func);
        }
    }

    pipe(func: MirFunc, ctx: MirFuncCtx): void {
        let classDefineArg = ctx.args.take(ClassDefineArg);
        if (!classDefineArg) {
            classDefineArg = new ClassDefineArg();
            for (let block of func.blocks) {
                for (let inst of block.stmts()) {
                    if (inst instanceof MirDefClass) {
                        classDefineArg.add(inst);
                    }
                }
            }
            ctx.args.set(ClassDefineArg, classDefineArg);
        }
        this.run(func, classDefineArg);
    }
}