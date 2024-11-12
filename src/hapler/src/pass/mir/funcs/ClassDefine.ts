import { Config, Pass } from "../../../core/Pass";
import { MirAccessor, MirDefClass, MirDefFunc, MirMeta, MirSet, MirStmt, MirStr } from "../../../model/mir/Mir";
import { MirFunc } from "../../../model/mir/MirFunc";
import { MirFuncPass } from "../FuncPass";

export class ClassDefine implements MirFuncPass {
    get name(): string {
        return "detach local used stmts";
    }
    run(t: MirFunc): void {
        for (let block of t.blocks) {
            for (let inst of block.stmts()) {
                inst = inst as MirStmt;
                if (inst instanceof MirAccessor) {
                    let target: MirDefClass = inst.target as MirDefClass;
                    let key: MirStr = inst.key as MirStr;
                    let getter = (inst.getter === MirMeta.UNDEFINED ? undefined : inst.getter as MirDefFunc);
                    let setter = (inst.setter === MirMeta.UNDEFINED ? undefined : inst.setter as MirDefFunc);
                    if (getter) target.arkClass.addPropFunc(getter.arkFunc);
                    if (setter) target.arkClass.addPropFunc(setter.arkFunc);
                } else if (inst instanceof MirSet) {
                    let target: MirDefClass = inst.target as MirDefClass;
                    let key: MirStr = inst.key as MirStr;
                    let obj: MirDefFunc = inst.obj as MirDefFunc;
                    target.arkClass.addPropFunc(obj.arkFunc);
                }
            }
        }
    }
}