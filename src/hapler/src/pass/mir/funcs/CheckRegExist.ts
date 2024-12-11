import { VisitMirFunc } from "../../../common/mir/VisitMirFunc";
import { MirReg, MirStmt } from "../../../model/mir/Mir";
import { MirFunc } from "../../../model/mir/MirFunc";
import { MirFuncPass } from "../FuncPass";

export class CheckRegExist implements MirFuncPass {
    get name(): string {
        return "check whether reg exist";
    }

    run(t: MirFunc): void {
        let hasReg = false;

        const visitor = new VisitMirFunc(t);
        visitor.visit((stmt: MirStmt) => {
            if (stmt instanceof MirReg) { // Replace usesReg() with the actual method/property to check for MirReg
                hasReg = true;
                console.log(`MirFunc contains MirReg after PhiElimination:`, stmt);
            }
        });

        // if (!hasReg) {
        //     console.log(`No statement uses MirReg in function: ${t.name}`);
        // }
    }
}