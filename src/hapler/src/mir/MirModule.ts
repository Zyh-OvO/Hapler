import { MirFunc } from "./MirFunc";

export class ArkModule {
    entry: MirFunc;

    constructor(entry: MirFunc) {
        this.entry = entry;
    }
}