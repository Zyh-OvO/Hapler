import { MirSet, MirStr } from "../../../model/mir/Mir";
import { MirClass } from "../../../model/mir/MirClass";
import { MirContextSymbol } from "../../../model/mir/MirOp";
import { MirClassPassMgr, MirClassPass } from "../ClassPass";

export class FieldInfer implements MirClassPass<void> {
    name = "FieldInfer";
    
    run(mirClass: MirClass, mgr: MirClassPassMgr) {
        for (const mirFunc of mirClass.props) {
            let thisCtx = mirFunc.func.mirContexts_.get(MirContextSymbol.This)!;
            for(let use of thisCtx.users()) {
                if(use instanceof MirSet) {
                    let mirSet = use as MirSet;
                    if(mirSet.key() instanceof MirStr) {
                        let mirVar = mirSet.key() as MirStr;
                        let name = mirVar.value;
                        if(!mirClass.props.find(p => p.name == name)) {
                            mirClass.addField(name);
                        }
                    }
                }
            }
        }
    }

}