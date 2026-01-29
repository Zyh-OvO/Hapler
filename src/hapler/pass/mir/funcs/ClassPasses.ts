import { MirFunc } from "../../../model/mir/MirFunc";
import { FieldInfer } from "../classes/FieldInfer";
import { MirClassCtx, MirClassPassMgr } from "../ClassPass";
import { MirFuncPass, MirFuncCtx } from "../FuncPass";

export class ClassPasses implements MirFuncPass {
    get name(): string {
        return "ClassPasses";
    }

    run(func: MirFunc): void {
        for(let mirDefClass of func.classes) {
            let mirClassPassMgr = new MirClassPassMgr([
                FieldInfer
            ]);
            let ctx = new MirClassCtx(mirClassPassMgr);
            ctx.run(mirDefClass.mirClass);
        }
    }

    pipe(obj: MirFunc, ctx: MirFuncCtx): void {
        this.run(obj);
    }
}