import { AnyKey, AnyMap } from "../../core/AnyMap";
import { Pass } from "../../core/Pass";
import { MirFunc } from "../../model/mir/MirFunc";

export class MirFuncPassMgr {
    public args: AnyMap<MirFuncArg>;
    private passes: AnyKey<MirFuncPass<any>>[] = [];
    constructor(passes: AnyKey<MirFuncPass<any>>[]) {
        this.args = new AnyMap();
        this.passes = passes;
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