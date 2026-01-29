import { MirMeta } from "../../../model/mir/Mir";
import { MirFunc } from "../../../model/mir/MirFunc";
import { DebugAsserts } from "../../../utils/DebugAsserts";
import { MirFuncPass, MirFuncCtx } from "../FuncPass";
import { MirCondSet } from "./FindAllConds";


export class RemoveFakeCond implements MirFuncPass<MirCondSet> {
    get name(): string {
        return "remove mircond which is always true or false";
    }

    run(t: MirFunc, condSet: MirCondSet): void {
        for (let mirCond of condSet.mirConds) {
            if (mirCond.cond() === MirMeta.TRUE) {
                let block = mirCond.block!;
                DebugAsserts.assert(block !== undefined, "mirCond block is undefined");
                // keep trueLabel block, remove falseLabel block
                DebugAsserts.assert(block.nexts.length === 2, "mirCond nexts length is not 2");
                block.nexts[1].prevs = block.nexts[1].prevs.filter(prev => prev !== block);
                block.nexts = [block.nexts[0]];
                // remove mirCond
                mirCond.delete(true);
            }
            else if (mirCond.cond() === MirMeta.FALSE) {
                let block = mirCond.block!;
                DebugAsserts.assert(block !== undefined, "mirCond block is undefined");
                // keep falseLabel block, remove trueLabel block
                DebugAsserts.assert(block.nexts.length === 2, "mirCond nexts length is not 2");
                block.nexts[0].prevs = block.nexts[0].prevs.filter(prev => prev !== block);
                block.nexts = [block.nexts[1]];
                // remove mirCond
                mirCond.delete(true);
            }
        }
    }

    pipe(obj: MirFunc, ctx: MirFuncCtx): void {
        let condSet = ctx.args.get(MirCondSet);
        if (!condSet) {
            DebugAsserts.assert(false, `must have mircond set ctx parameter`);
            return;
        }
        this.run(obj, condSet);
    }
}