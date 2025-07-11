import { Stmt } from "../../../core/base/Stmt";
import { BasicBlock } from "../../../core/graph/BasicBlock";
import { MirStmt } from "../../model/mir/Mir";
import { MirBlock } from "../../model/mir/MirBlock";
import { AbstractArkMethodBuilder, ArkMethodBuilder } from "./ArkMethodBuilder";
import { ArkStmtBuilder } from "./ArkStmtBuilder";

export class ArkBlockBuilder {
    arkMethodBuilder: AbstractArkMethodBuilder;
    mirBlock?: MirBlock;
    arkBlock: BasicBlock;
    constructor(arkMethodBuilder: AbstractArkMethodBuilder, block?: MirBlock) {
        this.arkMethodBuilder = arkMethodBuilder;
        this.mirBlock = block;
        this.arkBlock = new BasicBlock();
    }

    push(stmt: Stmt) {
        this.arkBlock.addStmt(stmt);
    }

    build(): BasicBlock {
        let arkStmtBuilder = new ArkStmtBuilder(this);
        for (let stmt of this.mirBlock?.stmts() ?? []) {
            let arkStmt = arkStmtBuilder.stmt(stmt as MirStmt);
            if (arkStmt) {
                this.arkBlock.addStmt(arkStmt);
            }
        }
        return this.arkBlock;
    }
}