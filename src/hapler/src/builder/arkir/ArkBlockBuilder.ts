import { ArkBlock } from "../../model/arkir/ArkBlock";
import { MirStmt } from "../../model/mir/Mir";
import { MirBlock } from "../../model/mir/MirBlock";
import { ArkMethodBuilder } from "./ArkMethodBuilder";
import { ArkStmtBuilder } from "./ArkStmtBuilder";

export class ArkBlockBuilder{
    arkMethodBuilder: ArkMethodBuilder;
    mirBlock: MirBlock;
    arkBlock: ArkBlock;
    constructor(arkMethodBuilder: ArkMethodBuilder,block: MirBlock){
        this.arkMethodBuilder = arkMethodBuilder;
        this.mirBlock = block;
        this.arkBlock = new ArkBlock();
    }

    build(): ArkBlock{
        let arkStmtBuilder = new ArkStmtBuilder(this);
        for(let stmt of this.mirBlock.stmts()){
            arkStmtBuilder.build(stmt as MirStmt);
        }
        return this.arkBlock;
    }
}