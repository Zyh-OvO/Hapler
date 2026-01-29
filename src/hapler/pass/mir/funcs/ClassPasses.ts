import { MirFunc } from "../../../model/mir/MirFunc";
import { FieldInfer } from "../classes/FieldInfer";
import { MirClassPassCtx, MirClassPassMgr } from "../ClassPass";
import { MirFuncPass, MirFuncCtx } from "../FuncPass";

export class ClassPasses implements MirFuncPass {
    get name(): string {
        return "ClassPasses";
    }

    run(func: MirFunc, ctx: MirFuncCtx): void {
        for(let mirDefClass of func.classes) {
            let mirClassPassMgr = new MirClassPassMgr([
                FieldInfer
            ]);
            let ctx = new MirClassPassCtx(mirClassPassMgr);
            ctx.run(mirDefClass.mirClass);
        }
    }

}