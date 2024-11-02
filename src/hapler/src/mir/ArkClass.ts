import { ArkFunc } from "./ArkFunc";

export class ArkClass {
    ctFunc: ArkFunc;
    props: ArkProp[];
    parent: ArkClass;

    constructor(ctFunc: ArkFunc, propFuncs: ArkProp[], parentClass: ArkClass) {
        this.ctFunc = ctFunc;
        this.props = propFuncs;
        this.parent = parentClass;
    }
}

export class ArkProp {
    func: ArkFunc;

    constructor(func: ArkFunc) {
        this.func = func;
    }
}