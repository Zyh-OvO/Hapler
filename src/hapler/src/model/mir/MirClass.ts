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
    staticProps: MirProp[];
    fields: MirField[];
    staticFields: MirField[];

    constructor(ctor: MirFunc, propFuncs: MirProp[], staticPropFuncs: MirProp[]) {
        this.name = ctor.name;
        this.ctor = ctor;
        this.ctor.name = ClassNames.CONSTRUCTOR;
        this.props = propFuncs;
        this.staticProps = staticPropFuncs;
        this.fields = [];
        this.staticFields = [];
    }

    addPropFunc(func: MirFunc, propType: MirPropType, field: string) {
        this.props.push(new MirProp(func, propType, field));
    }

    addField(name: string) {
        this.fields.push(new MirField(name));
    }

    addStaticPropFunc(func: MirFunc, propType: MirPropType, field: string) {
        this.staticProps.push(new MirProp(func, propType, field));
    }

    addStaticField(name: string) {
        this.staticFields.push(new MirField(name));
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

export class MirField {
    name: string;
    constructor(name: string) {
        this.name = name;
    }
}
