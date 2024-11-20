import { AbcLit } from "../../model/abc/AbcInst";
import { MirClass, MirProp, MirPropType } from "../../model/mir/MirClass";
import { FuncBuilder } from "./FuncBuilder";

export class ClassBuilder {
    funcBuilder: FuncBuilder;
    defIndex: number;
    constructor(funcBuilder: FuncBuilder, paraNum: number, defIndex: number) {
        this.funcBuilder = funcBuilder;
        this.defIndex = defIndex;
    }

    parseLits(ctor: string, lits: AbcLit[]): MirClass {
        // todo: class
        let ctFunc = this.funcBuilder.defFunc(ctor, this.defIndex);
        let props: MirProp[] = [];
        for (let lit of lits) {
            let propFunc = this.funcBuilder.defFunc(lit.name, this.defIndex);
            // 区分
            props.push(new MirProp(propFunc, MirPropType.Function, lit.name));
        }
        return new MirClass(ctFunc, props);
    }
}