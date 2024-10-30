import { ArkFunc } from "./ArkFunc";

export class ArkClass {
    ctFunc: ArkFunc;
    props: ArkProp[];

    constructor(ctFunc: ArkFunc, propFuncs: ArkProp[]) {
        this.ctFunc = ctFunc;
        this.props = propFuncs;
    }
}

export class ArkProp {
    func: ArkFunc;

    constructor(func: ArkFunc) {
        this.func = func;
    }
}