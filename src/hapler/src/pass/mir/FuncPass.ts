import { AnyMap } from "../../core/AnyMap";
import { Pass } from "../../core/Pass";
import { MirFunc } from "../../model/mir/MirFunc";

export class MirFuncCtx {
    public args: AnyMap<MirFuncArg>;
    constructor() {
        this.args = new AnyMap();
    }
};
export interface MirFuncArg { }
export interface MirFuncPass<Ret = void> extends Pass<MirFunc, MirFuncCtx, Ret> { }