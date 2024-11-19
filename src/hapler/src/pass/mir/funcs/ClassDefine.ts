import { Config, Pass } from "../../../core/Pass";
import { MirAccessor, MirDefClass, MirDefFunc, MirGet, MirMeta, MirSet, MirStmt, MirStr } from "../../../model/mir/Mir";
import { MirFunc } from "../../../model/mir/MirFunc";
import { DebugAsserts } from "../../../utils/DebugAsserts";
import { MirFuncPass, MirFuncPassMgr } from "../FuncPass";

export class ClassDefineArg {
    classDefines: MirDefClass[];

    constructor() {
        this.classDefines = [];
    }

    add(c: MirDefClass) {
        this.classDefines.push(c);
    }
}

export class ClassDefine implements MirFuncPass {
    get name(): string {
        return "detach local used stmts";
    }

    define(t: MirFunc, c: MirDefClass) {
        let prototypes: MirGet[] = [];
        for (let user of c.users()) {
            if (user instanceof MirGet) {
                let obj = user.obj;
                let key = user.key as MirStr;
                DebugAsserts.assert(key instanceof MirStr, "mirget key must be a mirstr");
                if (obj === c && key.value === "prototype") {
                    prototypes.push(user);
                }
            }
        }

        for (let p of prototypes) {
            for (let user of p.users()) {
                if (user instanceof MirAccessor) {
                    let target: MirGet = user.target as MirGet;
                    DebugAsserts.assert(target === p, "mirAccessor target must be prototype");
                    let key: MirStr = user.key as MirStr;
                    let getter = (user.getter === MirMeta.UNDEFINED ? undefined : user.getter as MirDefFunc);
                    let setter = (user.setter === MirMeta.UNDEFINED ? undefined : user.setter as MirDefFunc);
                    if (getter) c.arkClass.addPropFunc(getter.arkFunc);
                    if (setter) c.arkClass.addPropFunc(setter.arkFunc);
                } else if (user instanceof MirSet) {
                    let target: MirGet = user.target as MirGet;
                    DebugAsserts.assert(target === p, "mirSet target must be prototype");
                    let key: MirStr = user.key as MirStr;
                    let obj: MirDefFunc = user.obj as MirDefFunc;
                    c.arkClass.addPropFunc(obj.arkFunc);
                }
            }
        }
    }

    run(t: MirFunc, mgr: MirFuncPassMgr): void {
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
            this.define(t, c);
        }
    }
}