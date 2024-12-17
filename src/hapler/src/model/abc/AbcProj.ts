import { AbcFunc } from "./AbcFunc";
import { AbcModule } from "./AbcModule";

export class AbcProj {
    funcs: Map<string, AbcFunc>; // sign -> AbcFunc
    modules: Map<string, AbcModule>; // name -> AbcModule
    constructor() {
        this.funcs = new Map();
        this.modules = new Map();
    }

    findFunc(sign: string): AbcFunc | undefined {
        return this.funcs.get(sign)
    }

    findModule(name: string): AbcModule | undefined {
        return this.modules.get(name)
    }

    findModuleByModuleRecordIdx(moduleRecordIdx: string): AbcModule | undefined {
        for (const module of this.modules.values()) {
            if (module.moduleRecordIdx === moduleRecordIdx) {
                return module;
            }
        }
        return undefined;
    }
}