import { ClassNames } from "./Consts";
import { MirFunc } from "./MirFunc";

export enum MirMethodType {
    Getter,
    Setter,
    Function
}

export class MirClass {
    name: string;
    ctor: MirFunc;

    instMethods: MirMethod[];
    statMethods: MirMethod[];
    instFields: MirField[];
    statFields: MirField[];

    constructor(ctor: MirFunc, instMethods: MirMethod[], statMethods: MirMethod[]) {
        this.name = ctor.name;
        this.ctor = ctor;
        ctor.name = ctor.name + "." + ClassNames.CONSTRUCTOR;
        this.instMethods = instMethods;
        this.statMethods = statMethods;
        this.instFields = [];
        this.statFields = [];
    }

    addInstMethod(func: MirFunc, methodType: MirMethodType, field: string) {
        this.instMethods.push(new MirMethod(func, methodType, field));
    }

    addInstField(name: string) {
        this.instFields.push(new MirField(name));
    }

    addStatMethod(func: MirFunc, methodType: MirMethodType, field: string) {
        this.statMethods.push(new MirMethod(func, methodType, field));
    }

    addStatField(name: string) {
        this.statFields.push(new MirField(name));
    }
}

export class MirMethod {
    func: MirFunc;
    name: string;
    methodType: MirMethodType;

    constructor(func: MirFunc, methodType: MirMethodType, name: string) {
        this.func = func;
        this.methodType = methodType;
        this.name = name;
    }
}

export class MirField {
    name: string;
    constructor(name: string) {
        this.name = name;
    }
}
