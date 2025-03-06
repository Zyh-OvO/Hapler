import { ClassNames } from "./Consts";
import { MirFunc } from "./MirFunc";

export enum MirPropType {
    Getter,
    Setter,
    Function
}

export class MirClass {
    name: string;
    ctor: MirFunc;
    props: MirProp[];


    constructor(ctor: MirFunc, propFuncs: MirProp[]) {
        this.name = ctor.name;
        this.ctor = ctor;
        this.ctor.name = ClassNames.CONSTRUCTOR;
        this.props = propFuncs;
    }

    addPropFunc(func: MirFunc, propType: MirPropType, field: string) {
        this.props.push(new MirProp(func, propType, field));
    }
}

export class MirProp {
    func: MirFunc;
    name: string;
    propType: MirPropType;

    constructor(func: MirFunc, propType: MirPropType, name: string) {
        this.func = func;
        this.propType = propType;
        this.name = name;
    }
}