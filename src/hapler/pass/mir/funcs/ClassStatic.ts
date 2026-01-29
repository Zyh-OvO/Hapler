import { MirFuncPass, MirFuncCtx } from '../FuncPass';
import { MirFunc } from '../../../model/mir/MirFunc';
import { MirContextSymbol } from '../../../model/mir/MirOp';

export class ClassStatic implements MirFuncPass {
    get name(): string {
        return "ClassStatic";
    }

    run(func: MirFunc, ctx: MirFuncCtx): void {
        for (let mirDefClass of func.classes) {
            let allFuncs: MirFunc[] = mirDefClass.mirClass.statMethods.map((v) => v.func);
            for (const mirFunc of allFuncs) {
                let thisCtx = mirFunc.mirContexts.get(MirContextSymbol.This)!;
                thisCtx.replaceUsers(mirDefClass);
            }
        }
    }
}