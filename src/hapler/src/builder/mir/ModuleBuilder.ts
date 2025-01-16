import { AbcProj } from "../../model/abc/AbcProj";
import { MirModule } from "../../model/mir/MirModule";
import { FuncBuilder } from "./FuncBuilder";
import { LexStack } from "./LexStack";
import { AbcModule } from "../../model/abc/AbcModule";
import { MirVar } from "../../model/mir/Mir";
import { DebugAsserts } from "../../utils/DebugAsserts";
import { Asserts } from "../../utils/Asserts";
import { MirFuncPassMgr } from "../../pass/mir/FuncPass";

export class ModuleBuilder {
    abcProj_: AbcProj;
    abcModule_: AbcModule;
    private lexStack_: LexStack;
    private importVars_: MirVar[];
    private exportVars_: MirVar[];

    constructor(abcProj: AbcProj, abcModule: AbcModule) {
        this.abcProj_ = abcProj;
        this.lexStack_ = new LexStack();
        this.abcModule_ = abcModule;
        this.importVars_ = new Array(abcModule.imports.length);
        this.exportVars_ = new Array(abcModule.exports.length);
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
            let importVar = new MirVar(this.abcModule_.imports[index].localName);
            this.importVars_[index] = importVar;
        }
        return this.importVars_[index];
    }

    getOrInitExportVar(index: number): MirVar {
        DebugAsserts.assert(index < this.exportVars_.length, `index ${index} out of exports range`);
        if (!this.exportVars_[index]) {
            let exportVar = new MirVar(this.abcModule_.exports[index].localName);
            this.exportVars_[index] = exportVar;
        }
        return this.exportVars_[index];
    }

    static fromModule(abcProj: AbcProj, moduleName: string, mgr: MirFuncPassMgr): MirModule {
        let module_ = abcProj.findModule(moduleName);
        if (!module_) {
            return Asserts.todo(`module ${moduleName} not found`);
        }
        let builder = new ModuleBuilder(abcProj, module_);
        let entryName = moduleName + ".func_main_0:(any,any,any)";
        //todo name2entryname
        return builder.fromEntry(entryName, mgr);
    }

    fromEntry(sign: string, mgr: MirFuncPassMgr): MirModule {
        let entryFunc = this.abcProj_.findFuncBySign(sign)!;
        DebugAsserts.assert(entryFunc !== undefined, `entryFunc ${sign} not found`);
        let builder = new FuncBuilder(this, entryFunc, 0, mgr);
        let mirModule = new MirModule(sign, builder.build());
        return mirModule;
    }
}