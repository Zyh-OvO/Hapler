import { AbcFunc } from "./AbcFunc";

export class AbcProj {
    funcs: Map<string, AbcFunc>;
    constructor() {
        this.funcs = new Map();
    }
}