import { MirFunc } from "./MirFunc";

export enum MirPropType {
    Getter,
    Setter,
    Function
}

export class MirClass {
    name: string;
    ctFunc: MirFunc;
    props: MirProp[];

        
    constructor(ctFunc: MirFunc, propFuncs: MirProp[]) {
        this.name = "";
        this.ctFunc = ctFunc;
        this.props = propFuncs;
    }

    addPropFunc(func: MirFunc, propType: MirPropType, field: string) {
        this.props.push(new MirProp(func, propType, field));
    }
}

export class MirProp {
    func: MirFunc;
    field: string;
    propType: MirPropType;

    constructor(func: MirFunc, propType: MirPropType, field: string) {
        this.func = func;
        this.propType = propType;
        this.field = field;
    }
}