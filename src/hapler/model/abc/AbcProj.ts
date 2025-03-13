import { AbcFunc } from "./AbcFunc";
import { AbcModule } from "./AbcModule";

export class AbcProj {
    funcs: Map<string, AbcFunc>; // sign -> AbcFunc
    modules: Map<string, AbcModule>; // name -> AbcModule
    nameToSign: Map<string, string>; // name -> sign
    
    constructor() {
        this.funcs = new Map();
        this.modules = new Map();
        this.nameToSign = new Map();
    }

    findFuncBySign(sign: string): AbcFunc | undefined {
        return this.funcs.get(sign)
    }

    findFuncByName(name: string): AbcFunc | undefined {
        const sign = this.nameToSign.get(name);
        if (sign) {
            return this.funcs.get(sign);
        }
        return undefined;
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