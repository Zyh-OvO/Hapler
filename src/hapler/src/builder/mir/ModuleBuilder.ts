import { AbcProj } from "../../model/abc/AbcProj";
import { MirModule } from "../../model/mir/MirModule";
import { MirLexVar } from "../../model/mir/Mir";
import { FuncBuilder } from "./FuncBuilder";
import { LexStack } from "./LexStack";

export class ModuleBuilder {
    arkProj_: AbcProj;
    private lexStack_: LexStack;
    constructor(arkProj: AbcProj,) {
        this.arkProj_ = arkProj;
        this.lexStack_ = new LexStack();
    }

    abcProj(): AbcProj {
        return this.arkProj_;
    }

    lexStack():LexStack{
        return this.lexStack_;
    }

    static fromModule(arkProj: AbcProj, name: string) {
        let builder = new ModuleBuilder(arkProj);
        builder.fromEntry(name);
    }

    fromEntry(name: string) {
        let entry = this.arkProj_.findFunc(name)!;
        let builder = new FuncBuilder(this, entry, 0)
        let arkModule = new MirModule(name, builder.build());
        return arkModule;
    }
}