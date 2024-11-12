import { AnyMap } from "../../core/AnyMap";
import { Pass } from "../../core/Pass";
import { MirFunc } from "../../mir/MirFunc";

export type FuncCtx = AnyMap<PassArg>;
export interface PassArg { }
export interface FuncPass<Ret = void> extends Pass<MirFunc, FuncCtx, Ret> { }