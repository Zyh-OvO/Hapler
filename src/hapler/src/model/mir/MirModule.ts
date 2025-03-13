import { MirFunc } from "./MirFunc";

export class MirModule {
    entry: MirFunc;
    name: string;
    constructor(name: string, entry: MirFunc) {
        this.entry = entry;
        this.name = name
    }
}