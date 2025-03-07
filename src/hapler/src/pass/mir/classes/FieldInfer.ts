import { MirGet, MirSet, MirStr } from "../../../model/mir/Mir";
import { MirClass } from "../../../model/mir/MirClass";
import { MirContextSymbol } from "../../../model/mir/MirOp";
import { MirClassPass, MirClassPassCtx } from "../ClassPass";

export class FieldInfer implements MirClassPass<void> {
    name = "FieldInfer";
    
    run(mirClass: MirClass, ctx: MirClassPassCtx) {
        for (const mirFunc of mirClass.props) {
            let thisCtx = mirFunc.func.mirContexts_.get(MirContextSymbol.This)!;
            for(let use of thisCtx.users()) {
                if(use instanceof MirSet) {
                    let mirSet = use as MirSet;
                    if(mirSet.obj() === thisCtx && mirSet.key() instanceof MirStr) {
                        let mirVar = mirSet.key() as MirStr;
                        let name = mirVar.value;
                        if(!mirClass.props.find(f => f.name == name)) {
                            mirClass.addField(name);
                        }
                    }
                }
                if(use instanceof MirGet) {
                    let mirGet = use as MirGet;
                    if(mirGet.obj() === thisCtx && mirGet.key() instanceof MirStr) {
                        let mirVar = mirGet.key() as MirStr;
                        let name = mirVar.value;
                        if(!mirClass.fields.find(f => f.name == name)) {
                            mirClass.addField(name);
                        }
                    }
                }
            }
        }
        for (const mirFunc of mirClass.staticProps) {
            let thisCtx = mirFunc.func.mirContexts_.get(MirContextSymbol.This)!;
            for(let use of thisCtx.users()) {
                if(use instanceof MirSet) {
                    let mirSet = use as MirSet;
                    if(mirSet.obj() === thisCtx && mirSet.key() instanceof MirStr) {
                        let mirVar = mirSet.key() as MirStr;
                        let name = mirVar.value;
                        if(!mirClass.staticProps.find(f => f.name == name)) {
                            mirClass.addStaticField(name);
                        }
                    }
                }
                if(use instanceof MirGet) {
                    let mirGet = use as MirGet;
                    if(mirGet.obj() === thisCtx && mirGet.key() instanceof MirStr) {
                        let mirVar = mirGet.key() as MirStr;
                        let name = mirVar.value;
                        if(!mirClass.staticProps.find(f => f.name == name)) {
                            mirClass.addStaticField(name);
                        }
                    }
                }
            }
        }
    }

}