import { AbcProj } from "../../model/abc/AbcProj";
import { ArkModule } from "../../model/mir/MirModule";
import { Abc2Mir } from "./Abc2Mir";
import { FuncBuilder } from "./FuncBuilder";
import { ModuleBuilder } from "./ModuleBuilder";

export class MirModuleBuilder {
    arkProj: AbcProj;
    constructor(arkProj: AbcProj) {
        this.arkProj = arkProj;
    }
    build() {
        let entries = [];
        for (let [k, v] of this.arkProj.funcs) {
            if (k.includes(".func_main_0:")) {
                entries.push(k);
            }
        }

        for (let entry of entries) {
            this.buildModule(entry);
        }
    }

    buildTest(name: string): ArkModule[] {
        let entries = [];

        for (let [k, v] of this.arkProj.funcs) {
            // if (k === "com.example.myapplication.entry.ets.case.branch_loop.func_main_0:(any,any,any)") {
            if (k === name) {
                entries.push(k);
            }
        }
        let modules = [];
        for (let entry of entries) {
            modules.push(this.buildModule(entry));
        }
        return modules;
    }

    buildModule(entry: string): ArkModule {
        let builder = new ModuleBuilder(this.arkProj);
        return builder.fromEntry(entry)
    }
}