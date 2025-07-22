import { Stmt } from "../../../core/base/Stmt";
import { BasicBlock } from "../../../core/graph/BasicBlock";
import { MirStmt } from "../../model/mir/Mir";
import { MirBlock } from "../../model/mir/MirBlock";
import { DebugAsserts } from "../../utils/DebugAsserts";
import { AbstractArkMethodBuilder } from "./ArkMethodBuilder";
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
                const cfg = this.arkMethodBuilder.arkMethod.getBody()!.getCfg();
                DebugAsserts.assert(cfg !== undefined, "CFG should not be undefined");
                arkStmt.setCfg(cfg);
            }
        }
        return this.arkBlock;
    }
}