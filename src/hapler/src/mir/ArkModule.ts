import { ArkFunc } from "./ArkFunc";

export class ArkModule {
    entry: ArkFunc;

    constructor(entry: ArkFunc) {
        this.entry = entry;
    }
}