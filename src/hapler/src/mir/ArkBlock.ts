import { LinkList } from "../core/Link";
import { Unit } from "../core/Unit";
import { MirStmt } from "./Mir";

export class ArkBlock {
    private stmts_: LinkList<MirStmt>;
    constructor() {
        this.stmts_ = new LinkList();
    }

    push(stmt: MirStmt) {
        stmt.block = this;
        this.stmts_.append(stmt)
    }
}