import { AbcFunc } from "./AbcFunc";
import { AbcModule } from "./AbcModule";

export class AbcProj {
    funcs: Map<string, AbcFunc>;
    modules: Map<string, AbcModule>;
    constructor() {
        this.funcs = new Map();
        this.modules = new Map();
    }

    findFunc(sign: string): AbcFunc|undefined {
        return this.funcs.get(sign)
    }

    findModule(sign: string): AbcModule|undefined {
        return this.modules.get(sign)
    }

    findModuleByModuleRecordIdx(moduleRecordIdx: string): AbcModule|undefined {
        for (const module of this.modules.values()) {
            if (module.moduleRecordIdx === moduleRecordIdx) {
                return module;
            }
        }
        return undefined;
    }
}