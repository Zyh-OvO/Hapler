import { MirFunc } from "./MirFunc";

export class MirClass {
    ctFunc: MirFunc;
    props: ArkProp[];

    constructor(ctFunc: MirFunc, propFuncs: ArkProp[]) {
        this.ctFunc = ctFunc;
        this.props = propFuncs;
    }

    addPropFunc(func: MirFunc) {
        this.props.push(new ArkProp(func));
    }
}

export class ArkProp {
    func: MirFunc;
    
    constructor(func: MirFunc) {
        this.func = func;
    }
}