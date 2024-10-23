import { Unit } from "../core/Unit";
import { MirStmt } from "./Mir";

export class ArkBlock {
    private stmts_: MirStmt[];
    constructor() {
        this.stmts_ = []
    }

    push(stmt: MirStmt) {
        stmt.block = this;
        this.stmts_.push(stmt)
    }
}