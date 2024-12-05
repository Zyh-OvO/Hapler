import { MirStmt } from "../../model/mir/Mir";
import { MirFunc } from "../../model/mir/MirFunc";

export class VisitMirFunc {
    func:MirFunc;
    constructor(func: MirFunc){
        this.func = func;
    }
    visit(onvisit:(a:MirStmt)=>void){

    }
}