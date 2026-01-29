import { MirFunc, MirTrap } from '../../../model/mir/MirFunc';
import { MirFuncPass, MirFuncCtx } from "../FuncPass";

export class RemoveEmptyTraps implements MirFuncPass<void> {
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

    pipe(obj: MirFunc, ctx: MirFuncCtx): void {
        this.run(obj);
    }
}