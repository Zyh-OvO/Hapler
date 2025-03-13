import { AbcLit, AbcLitType } from "../../model/abc/AbcInst";
import { MirClass, MirMethod, MirMethodType } from "../../model/mir/MirClass";
import { DebugAsserts } from "../../utils/DebugAsserts";
import { FuncBuilder } from "./FuncBuilder";

export class ClassBuilder {
    funcBuilder: FuncBuilder;
    defIndex: number;
    constructor(funcBuilder: FuncBuilder, paraNum: number, defIndex: number) {
        this.funcBuilder = funcBuilder;
        this.defIndex = defIndex;
    }

    parseLits(ctor: string, lits: AbcLit[]): MirClass {
        let ctFunc = this.funcBuilder.defFuncBySign(ctor, this.defIndex);
        let instMethods: MirMethod[] = [];
        let statMethods: MirMethod[] = [];

        DebugAsserts.assert(lits.length > 0, "lits.length > 0");
        DebugAsserts.assert(lits[lits.length - 1].litType == AbcLitType.INT, "lits[lits.length - 1].litType == AbcLitType.INT");
        let instanceMethodNum = lits[lits.length - 1].value as number;

        for (let [index, lit] of lits.entries()) {
            if (lit.litType == AbcLitType.METHOD) {
                let shortName: string = lit.value as string;
                DebugAsserts.assert(index + 1 < lits.length, "index + 1 < lits.length");
                DebugAsserts.assert(lits[index + 1].litType == AbcLitType.METHOD_AFFILIATE, "lits[index + 1].litType == AbcLitType.METHOD_AFFILIATE");
                let affiliate: number = lits[index + 1].value as number;
                // 替换ctFunc的最后一个字符串
                let name: string = ctFunc.name.replace(/([^\.]+)$/g, shortName);
                let propFunc = this.funcBuilder.defFuncByName(name, this.defIndex);
                if (instMethods.length < instanceMethodNum) {
                    instMethods.push(new MirMethod(propFunc, MirMethodType.Function, shortName));
                } else {
                    statMethods.push(new MirMethod(propFunc, MirMethodType.Function, shortName));
                }
            }
        }

        DebugAsserts.assert(instMethods.length == instanceMethodNum, "props.length == instanceMethodNum");

        return new MirClass(ctFunc, instMethods, statMethods);
    }
}