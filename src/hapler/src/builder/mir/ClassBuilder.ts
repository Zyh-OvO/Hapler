import { AbcLit, AbcLitType } from "../../model/abc/AbcInst";
import { MirClass, MirProp, MirPropType } from "../../model/mir/MirClass";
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
        let ctFunc = this.funcBuilder.defFunc(ctor, this.defIndex);
        let props: MirProp[] = [];
        for (let [index, lit] of lits.entries()) {
            if (lit.litType == AbcLitType.METHOD) {
                let shortName: string = lit.value as string;
                DebugAsserts.assert(index + 1 < lits.length, "index + 1 < lits.length");
                DebugAsserts.assert(lits[index + 1].litType == AbcLitType.METHOD_AFFILIATE, "lits[index + 1].litType == AbcLitType.METHOD_AFFILIATE");
                let affiliate: number = lits[index + 1].value as number;
                // 替换ctFunc的最后一个字符串
                let name: string = ctFunc.name.replace(/([^\.]+)$/g, shortName);
                let sign: string = `${name}:(${new Array(affiliate + 3).fill("any").join(",")})`;
                let propFunc = this.funcBuilder.defFunc(sign, this.defIndex);
                props.push(new MirProp(propFunc, MirPropType.Function, shortName));
            }
        }
        return new MirClass(ctFunc, props);
    }
}