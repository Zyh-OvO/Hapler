import { MirFunc } from "./MirFunc";

export class MirClass {
    ctFunc: MirFunc;
    props: ArkProp[];
    accessors: MirAccessor[];

    constructor(ctFunc: MirFunc, propFuncs: ArkProp[]) {
        this.ctFunc = ctFunc;
        this.props = propFuncs;
        this.accessors = [];
    }

    addPropFunc(func: MirFunc) {
        this.props.push(new ArkProp(func));
    }

    addAccessor(getter: MirFunc | undefined, setter: MirFunc | undefined) {
        this.accessors.push(new MirAccessor(getter, setter));
    }
}

export class ArkProp {
    func: MirFunc;

    constructor(func: MirFunc) {
        this.func = func;
    }
}

export class MirAccessor {
    private getter_?: MirFunc;
    private setter_?: MirFunc;

    constructor(getter?: MirFunc, setter?: MirFunc) {
        this.getter_ = getter;
        this.setter_ = setter;
    }

    get getter(): MirFunc | undefined {
        return this.getter_;
    }

    get setter(): MirFunc | undefined {
        return this.setter_;
    }
}