import { MirGoto } from "../../../model/mir/Mir";
import { MirBlock } from "../../../model/mir/MirBlock";
import { MirFunc } from "../../../model/mir/MirFunc";
import { DebugAsserts } from "../../../utils/DebugAsserts";
import { MirFuncPass } from "../FuncPass";

export class RemoveEmptyTraps implements MirFuncPass {
    get name(): string {
        return "remove empty traps";
    }
    run(t: MirFunc): void {
        let emptyTraps = [];
        for (let trap of t.body.traps) {
            if (trap.tries.length === 0 && trap.catches.length === 0) {
                emptyTraps.push(trap);
            }
        }
        t.body.traps = t.body.traps.filter((trap) => !emptyTraps.includes(trap));
    }
}