import { AbcProj } from "../../abc/AbcProj";
import { Abc2Mir } from "./Abc2Mir";

export class MirModuleBuilder {
    arkProj: AbcProj;
    constructor(arkProj: AbcProj) {
        this.arkProj = arkProj;
    }
    build() {
        let entries = [];
        for (let [k, v] of this.arkProj.funcs) {
            if (k.endsWith("func_main_0")) {
                entries.push(k);
            }
        }

        for (let entry of entries) {
        }
    }

    buildModule(entry:string){
        let builder = new Abc2Mir(this.arkProj);
        builder.fromModule(entry)
    }
}