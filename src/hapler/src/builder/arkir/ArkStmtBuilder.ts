import { Stmt } from "../../model/arkir/Stmt";
import { MirAccessor, MirArg, MirBin, MirCall, MirCallThis, MirCond, MirCopy, MirDefClass, MirDefFunc, MirGet, MirGoto, MirInstinct, MirLabel, MirLexVar, MirMeta, MirNum, MirRet, MirSet, MirStmt, MirStr, MirVar } from "../../model/mir/Mir";
import { MirClass } from "../../model/mir/MirClass";
import { DebugAsserts } from "../../utils/DebugAsserts";
import { ArkBlockBuilder } from "./ArkBlockBuilder";
import { ArkClassBuilder } from "./ArkClassBuilder";
import { ArkMethodBuilder } from "./ArkMethodBuilder";

export class ArkStmtBuilder{
    arkBlockBuilder: ArkBlockBuilder;
    constructor(arkBlockBuilder: ArkBlockBuilder){
        this.arkBlockBuilder = arkBlockBuilder;
    }
    build(mirStmt: MirStmt){
        if(mirStmt instanceof MirDefClass){
            let fileBuilder = this.arkBlockBuilder.arkMethodBuilder.arkFileBuilder;
            let builder = new ArkClassBuilder(fileBuilder,(mirStmt as MirDefClass).mirClass);
            fileBuilder.arkFile.addArkClass(builder.build());
        }
        else if(mirStmt instanceof MirDefFunc){
            let fileBuilder = this.arkBlockBuilder.arkMethodBuilder.arkFileBuilder;
            let builder = new ArkMethodBuilder(fileBuilder,(mirStmt as MirDefFunc).arkFunc);
            fileBuilder.arkFile.getDefaultClass().addMethod(builder.build());
        }
        else if(mirStmt instanceof MirMeta){
            
        }
        else if(mirStmt instanceof MirInstinct){
            
        }
        else if(mirStmt instanceof MirStr){
            
        }
        else if(mirStmt instanceof MirNum){
            
        }
        else if(mirStmt instanceof MirArg){
            
        }
        else if(mirStmt instanceof MirLexVar){
            
        }
        else if(mirStmt instanceof MirVar){
            
        }
        else if(mirStmt instanceof MirLabel){
            
        }
        else if(mirStmt instanceof MirCopy){
            let source = mirStmt.from();
            let target = mirStmt.to();
            DebugAsserts.assert(target instanceof MirVar,"copy to must be MirVar");
            
        }
        else if(mirStmt instanceof MirBin){
            
        }
        else if(mirStmt instanceof MirRet){
            
        }
        else if(mirStmt instanceof MirGoto){
            
        }
        else if(mirStmt instanceof MirCond){
            
        }
        else if(mirStmt instanceof MirCall){
            
        }
        else if(mirStmt instanceof MirCallThis){
            
        }
        else if(mirStmt instanceof MirGet){
            
        }
        else if(mirStmt instanceof MirSet){
            
        }
        else if(mirStmt instanceof MirAccessor){
            
        }
        return 
    }
}