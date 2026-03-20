import { AbcFunc } from "./AbcFunc";
import { AbcModule } from "./AbcModule";
import Logger, { LOG_MODULE_TYPE } from '../../../utils/logger';

const logger = Logger.getLogger(LOG_MODULE_TYPE.HAPLER, 'AbcProj');

export class AbcProj {
    funcs: Map<number, AbcFunc>; // id -> AbcFunc
    // entry function name -> function id
    entries: Map<string, number>;
    modules: Map<string, AbcModule>; // name -> AbcModule
    nameToSign: Map<string, string>; // name -> sign
    
    constructor() {
        this.funcs = new Map();
        this.entries = new Map();
        this.modules = new Map();
        this.nameToSign = new Map();
    }

    entryByName(name: string): AbcFunc | undefined {
        const id = this.entries.get(name);
        if (id) {
            return this.funcs.get(id);
        }
        logger.error(`entry ${name} not found`);
        return undefined;
    }

    findFuncById(id: number): AbcFunc | undefined {
        if (!this.funcs.has(id)) {
            logger.error(`func ${id} not found`);
            this.funcs.set(id,AbcFunc.stub(id));
        }
        return this.funcs.get(id);
    }
    
    findModule(name: string): AbcModule | undefined {
        return this.modules.get(name)
    }
}