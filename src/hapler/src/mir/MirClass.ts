import { MirFunc } from "./MirFunc";

export class MirClass {
    ctFunc: MirFunc;
    props: ArkProp[];

    constructor(ctFunc: MirFunc, propFuncs: ArkProp[]) {
        this.ctFunc = ctFunc;
        this.props = propFuncs;
    }
}

export class ArkProp {
    func: MirFunc;

    constructor(func: MirFunc) {
        this.func = func;
    }
}