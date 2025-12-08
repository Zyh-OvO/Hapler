import { VisitMirFunc } from "../../../common/mir/VisitMirFunc";
import { MirReg, MirStmt } from "../../../model/mir/Mir";
import { MirFunc } from "../../../model/mir/MirFunc";
import { Asserts } from "../../../utils/Asserts";
import { MirFuncPass } from "../FuncPass";

export class CheckRegExist implements MirFuncPass {
    get name(): string {
        return "check whether reg exist";
    }

    run(t: MirFunc): void {
        let hasReg = false;

        VisitMirFunc.visitAll(t, (stmt: MirStmt) => {
            if (stmt instanceof MirReg) { // Replace usesReg() with the actual method/property to check for MirReg
                hasReg = true;
                // Asserts.todo(`MirReg exist after reachDef: ${stmt.value()} in ${stmt.block?.label}`);
            }
        });
    }
}