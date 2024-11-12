import { AnyMap } from "../../core/AnyMap";
import { Pass } from "../../core/Pass";
import { MirFunc } from "../../model/mir/MirFunc";

export type ClassCtx = AnyMap<PassArg>;
export interface PassArg { }
export interface ClassPass<Ret=void> extends Pass<MirFunc, ClassCtx, Ret> { }