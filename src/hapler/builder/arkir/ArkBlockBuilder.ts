import { ArkAssignStmt, Stmt } from '../../../core/base/Stmt';
import { BasicBlock } from '../../../core/graph/BasicBlock';
import { MirStmt } from '../../model/mir/Mir';
import { MirBlock } from '../../model/mir/MirBlock';
import { DebugAsserts } from '../../utils/DebugAsserts';
import { AbstractArkMethodBuilder } from './ArkMethodBuilder';
import { ArkStmtBuilder } from './ArkStmtBuilder';
import { Local } from '../../../core/base/Local';
import { Value } from '../../../core/base/Value';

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
        const cfg = this.arkMethodBuilder.arkMethod.getBody()!.getCfg();
        DebugAsserts.assert(cfg !== undefined, 'CFG should not be undefined');
        stmt.setCfg(cfg);
    }

    assign(lhs: Local, rhs: Value): Stmt {
        const stmt = new ArkAssignStmt(lhs, rhs);
        if (!lhs.getDeclaringStmt()) {
            lhs.setDeclaringStmt(stmt);
        }
        this.push(stmt);
        return stmt;
    }

    build(): BasicBlock {
        let arkStmtBuilder = new ArkStmtBuilder(this);
        for (let stmt of this.mirBlock?.stmts() ?? []) {
            let arkStmt = arkStmtBuilder.stmt(stmt as MirStmt);
            if (arkStmt) {
                this.push(arkStmt);
            }
        }
        return this.arkBlock;
    }
}
