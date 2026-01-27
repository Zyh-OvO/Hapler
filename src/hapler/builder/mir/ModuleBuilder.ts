import { AbcProj } from '../../model/abc/AbcProj';
import { MirModule } from '../../model/mir/MirModule';
import { FuncBuilder } from './FuncBuilder';
import { LexStack } from './LexStack';
import { AbcExport, AbcModule } from '../../model/abc/AbcModule';
import { MirGlobal, MirImportVar, MirLexVar, MirRet, MirVar } from '../../model/mir/Mir';
import { DebugAsserts } from '../../utils/DebugAsserts';
import { Asserts } from '../../utils/Asserts';
import { MirFuncPassMgr } from '../../pass/mir/FuncPass';
import { MirFunc } from '../../model/mir/MirFunc';
import { VisitMirFunc } from '../../common/mir/VisitMirFunc';
import Logger, { LOG_MODULE_TYPE } from '../../../utils/logger';

const logger = Logger.getLogger(LOG_MODULE_TYPE.HAPLER, 'Mir');

export class GlobalCtx {
    syms: Map<string, MirGlobal> = new Map();

    constructor() {
    }

    getSym(name: string): MirGlobal {
        if (!this.syms.has(name)) {
            this.syms.set(name, new MirGlobal(name));
        }
        return this.syms.get(name)!;
    }
}

export class ModuleBuilder {
    abcProj_: AbcProj;
    abcModule_: AbcModule;
    private lexStack_: LexStack;
    private importVars_: MirImport[] = [];
    private exportVars_: MirExport[] = [];
    globalSym: GlobalCtx = new GlobalCtx();

    constructor(abcProj: AbcProj, abcModule: AbcModule) {
        this.abcProj_ = abcProj;
        this.lexStack_ = new LexStack();
        this.abcModule_ = abcModule;
        this.initImportExport(abcModule);
    }

    initImportExport(abcModule: AbcModule) {
        const anonMap = this.makeImportVars(abcModule);
        this.exportVars_ = this.makeExportVars(abcModule, anonMap);
    }

    makeImportVars(abcModule: AbcModule): Map<string, string> {
        const anonMap = new Map();
        let importVars = new Array(abcModule.imports.length);
        for (let i = 0; i < abcModule.imports.length; i++) {
            const import_ = abcModule.imports[i];
            const importVar = new MirImport(new MirImportVar(import_.localName, import_.moduleRequest), import_.importName, import_.moduleRequest);
            importVars[i] = importVar;
            if (import_.localName.startsWith(AbcExport.NS_PREFIX)) {
                anonMap.set(import_.localName, import_.moduleRequest);
            }
        }
        this.importVars_ = importVars;
        return anonMap;
    }

    makeExportVars(abcModule: AbcModule, anonMap: Map<string, string>) {
        let exportVars = new Array(abcModule.exports.length);
        for (let i = 0; i < abcModule.exports.length; i++) {
            const export_ = abcModule.exports[i];
            const request = export_.localName.startsWith(AbcExport.NS_PREFIX) ? anonMap.get(export_.localName) : export_.request;
            let exportVar = new MirExport(new MirVar(export_.localName), export_.exportName, request);
            exportVars[i] = exportVar;
        }
        this.exportVars_ = exportVars;
    }

    abcProj(): AbcProj {
        return this.abcProj_;
    }

    lexStack(): LexStack {
        return this.lexStack_;
    }

    getOrInitImportVar(index: number): MirVar {
        DebugAsserts.assert(index < this.importVars_.length, `index ${index} out of imports range`);
        if (!this.importVars_[index]) {
            let importVar = new MirImportVar(this.abcModule_.imports[index].localName, this.abcModule_.imports[index].moduleRequest);
            this.importVars_[index] = new MirImport(importVar, this.abcModule_.imports[index].importName, this.abcModule_.imports[index].moduleRequest);
        }
        return this.importVars_[index].localName;
    }

    getOrInitExportVar(index: number): MirVar {
        DebugAsserts.assert(index < this.exportVars_.length, `index ${index} out of exports range`);
        if (!this.exportVars_[index]) {
            let exportVar = new MirVar(this.abcModule_.exports[index].localName);
            this.exportVars_[index] = new MirExport(exportVar, this.abcModule_.exports[index].exportName);
        }
        return this.exportVars_[index].localName;
    }

    static fromModule(abcProj: AbcProj, moduleName: string, mgr: MirFuncPassMgr): MirModule | undefined {
        let module_ = abcProj.findModule(moduleName);
        if (!module_) {
            return Asserts.todo(`module ${moduleName} not found`);
        }
        let builder = new ModuleBuilder(abcProj, module_);
        let entryName = moduleName + '.func_main_0';
        //todo name2entryname
        return builder.fromEntry(entryName, mgr);
    }

    fromEntry(name: string, mgr: MirFuncPassMgr): MirModule | undefined {
        let entryFunc = this.abcProj_.findFuncByName(name)!;
        if (!entryFunc) {
            logger.warn(`entryFunc ${name} not found`);
            return undefined;
        }
        let builder = new FuncBuilder(this, entryFunc, this.lexStack().getTop(0), mgr, true);
        let entry = builder.build();
        let mirModule = new MirModule(this.abcModule_.name, entry);
        for (let import_ of this.importVars_) {
            mirModule.addImport(import_);
        }
        for (let export_ of this.exportVars_) {
            mirModule.addExport(export_);
        }

        this.removeEntryReturn(entry);
        this.handleGlobalAndClosure(mirModule);
        return mirModule;
    }

    private removeEntryReturn(mirFunc: MirFunc) {
        for (let block of mirFunc.blocks) {
            let stmts = block.stmts();
            for (let stmt of stmts) {
                if (stmt instanceof MirRet) {
                    block.remove(stmt);
                }
            }
        }
    }

    private handleGlobalAndClosure(mirModule: MirModule) {
        let entryFunc = mirModule.entry;
        VisitMirFunc.visitAll(entryFunc, (mirStmt) => {
            if (mirStmt instanceof MirImportVar) {
                entryFunc.addGlobal(mirStmt);
            }
        });
        for (const mirFunc of entryFunc.subFuncs) {
            this.findGlobalAndClosure(mirFunc, entryFunc);
        }
        for (const mirDefClass of entryFunc.classes) {
            this.findGlobalAndClosure(mirDefClass.mirClass.ctor, entryFunc);
            for (const method of mirDefClass.mirClass.instMethods) {
                this.findGlobalAndClosure(method.func, entryFunc);
            }
            for (const method of mirDefClass.mirClass.statMethods) {
                this.findGlobalAndClosure(method.func, entryFunc);
            }
        }
    }

    private findGlobalAndClosure(mirFunc: MirFunc, entry: MirFunc) {
        VisitMirFunc.visitAll(mirFunc, (mirStmt) => {
            if (mirStmt instanceof MirLexVar && mirStmt.defFunc !== mirFunc) {
                mirStmt.defFunc === entry ?
                    mirFunc.addGlobal(mirStmt) :
                    mirFunc.addClosure(mirStmt);
            } else if (mirStmt instanceof MirImportVar) {
                mirFunc.addGlobal(mirStmt);
            }
        });
        for (const subFunc of mirFunc.subFuncs) {
            this.findGlobalAndClosure(subFunc, entry);
        }
        for (const mirDefClass of mirFunc.classes) {
            this.findGlobalAndClosure(mirDefClass.mirClass.ctor, entry);
            for (const method of mirDefClass.mirClass.instMethods) {
                this.findGlobalAndClosure(method.func, entry);
            }
            for (const method of mirDefClass.mirClass.statMethods) {
                this.findGlobalAndClosure(method.func, entry);
            }
        }
    }
}

export class MirImport {
    localName: MirVar;
    importName: string;
    moduleRequest: string;

    constructor(localName: MirVar, importName: string, moduleRequest: string) {
        this.localName = localName;
        this.importName = importName;
        this.moduleRequest = moduleRequest;
    }
}

export class MirExport {
    localName: MirVar;
    exportName: string;
    request?: string;

    constructor(localName: MirVar, exportName: string, request?: string) {
        this.localName = localName;
        this.exportName = exportName;
        this.request = request;
    }
}

