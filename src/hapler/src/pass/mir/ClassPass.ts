import { AnyMap } from "../../core/AnyMap";
import { Pass } from "../../core/Pass";
import { MirFunc as MirClass } from "../../model/mir/MirFunc";


export class MirClassCtx {
    public args: AnyMap<MirClassArg>;
    constructor() {
        this.args = new AnyMap();
    }
};
export interface MirClassArg { }
export interface MirClassPass<Ret = void> extends Pass<MirClass, MirClassCtx, Ret> { }