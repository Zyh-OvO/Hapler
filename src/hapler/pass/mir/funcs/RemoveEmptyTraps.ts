import { MirGoto } from "../../../model/mir/Mir";
import { MirBlock } from "../../../model/mir/MirBlock";
import { MirFunc, MirTrap } from '../../../model/mir/MirFunc';
import { DebugAsserts } from "../../../utils/DebugAsserts";
import { MirFuncPass } from "../FuncPass";

export class RemoveEmptyTraps implements MirFuncPass {
    get name(): string {
        return "remove empty traps";
    }
    run(t: MirFunc): void {
        let emptyTraps: MirTrap[] = [];
        for (let trap of t.traps) {
            if (trap.tries.length === 0 && trap.catches.length === 0) {
                emptyTraps.push(trap);
            }
        }
        t.traps = t.traps.filter((trap) => !emptyTraps.includes(trap));
    }
}