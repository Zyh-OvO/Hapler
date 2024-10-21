import { Unit } from "../core/Unit";
import { MirStmt } from "./Mir";

export class ArkBlock{
    stmts: MirStmt[];
    constructor(){
        this.stmts = []
    }
}