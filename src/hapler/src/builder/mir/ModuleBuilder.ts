import { AbcProj } from "../../model/abc/AbcProj";
import { MirModule } from "../../model/mir/MirModule";
import { FuncBuilder } from "./FuncBuilder";
import { LexStack } from "./LexStack";
import { AbcModule } from "../../model/abc/AbcModule";
import { MirVar } from "../../model/mir/Mir";

export class ModuleBuilder {
    abcProj_: AbcProj;
    abcModule_: AbcModule;
    private lexStack_: LexStack;
    private importVars_: MirVar[];

    constructor(abcProj: AbcProj, abcModule: AbcModule) {
        this.abcProj_ = abcProj;
        this.lexStack_ = new LexStack();
        this.abcModule_ = abcModule;
        this.importVars_ = new Array(abcModule.imports.length);
    }

    abcProj(): AbcProj {
        return this.abcProj_;
    }

    lexStack(): LexStack {
        return this.lexStack_;
    }

    getOrInitImportVar(index: number): MirVar {
        if (!this.importVars_[index]) {
            let importVar = new MirVar(this.abcModule_.imports[index].localName);
            this.importVars_[index] = importVar;
        }
        return this.importVars_[index];
    }

    static fromModule(abcProj: AbcProj, name: string): MirModule {
        let builder = new ModuleBuilder(abcProj, abcProj.findModule(name)!);
        let entryName = name + ".func_main_0:(any,any,any)";
        //todo name2entryname
        return builder.fromEntry(entryName);
    }

    fromEntry(name: string): MirModule {
        let entry = this.abcProj_.findFunc(name)!;
        let builder = new FuncBuilder(this, entry, 0)
        let mirModule = new MirModule(name, builder.build());
        return mirModule;
    }
}