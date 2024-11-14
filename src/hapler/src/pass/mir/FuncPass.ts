import { AnyKey, AnyMap } from "../../core/AnyMap";
import { Pass } from "../../core/Pass";
import { MirFunc } from "../../model/mir/MirFunc";

export class MirFuncPassMgr {
    private args_: AnyMap<MirFuncArg>;
    private passes: AnyKey<MirFuncPass<any>>[] = [];
    constructor(passes: AnyKey<MirFuncPass<any>>[]) {
        this.args_ = new AnyMap();
        this.passes = passes;
    }

    get args(): AnyMap<MirFuncArg> {
        return this.args_
    }
    
    run(t: MirFunc) {
        for (let Ptype of this.passes) {
            let pass = new Ptype();
            pass.run(t, this);
        }
    }
};
export interface MirFuncArg { }
export interface MirFuncPass<Ret = void> extends Pass<MirFunc, MirFuncPassMgr, Ret> { }