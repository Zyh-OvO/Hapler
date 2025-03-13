import { MirFunc } from "../../../model/mir/MirFunc";
import { FieldInfer } from "../classes/FieldInfer";
import { MirClassPassCtx, MirClassPassMgr } from "../ClassPass";
import { MirFuncPass, MirFuncPassCtx } from "../FuncPass";

export class ClassPasses implements MirFuncPass<void> {
    name = "ClassPasses";

    run(func: MirFunc, ctx: MirFuncPassCtx): void {
        for(let mirClass of func.classes) {
            let mirClassPassMgr = new MirClassPassMgr([
                FieldInfer
            ]);
            let ctx = new MirClassPassCtx(mirClassPassMgr);
            ctx.run(mirClass);
        }
    }

}