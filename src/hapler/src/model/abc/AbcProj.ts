import { AbcFunc } from "./AbcFunc";

export class AbcProj {
    funcs: Map<string, AbcFunc>;
    constructor() {
        this.funcs = new Map();
    }

    findFunc(sign: string): AbcFunc|undefined {
        return this.funcs.get(sign)
    }
}