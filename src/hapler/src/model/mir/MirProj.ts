import { MirModule } from "./MirModule";

export class MirProj {
    mirModules: MirModule[] = [];
    constructor() {

    }
    addModule(m: MirModule) {
        this.mirModules.push(m);
    }
    modules(): MirModule[] {
        return this.mirModules;
    }
}