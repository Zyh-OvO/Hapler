import { AbcProj } from "../../model/abc/AbcProj";
import { MirModule } from "../../model/mir/MirModule";
import { MirProj } from "../../model/mir/MirProj";
import { Abc2Mir } from "./Abc2Mir";
import { FuncBuilder } from "./FuncBuilder";
import { ModuleBuilder } from "./ModuleBuilder";

export class MirModuleBuilder {
    arkProj: AbcProj;
    constructor(arkProj: AbcProj) {
        this.arkProj = arkProj;
    }
    build(): MirProj {
        let proj = new MirProj();
        let entries = [];
        for (let [k, v] of this.arkProj.funcs) {
            if (k.includes(".func_main_0:")) {
                entries.push(k);
            }
        }

        for (let entry of entries) {
            proj.addModule(this.buildModule(entry));
        }
        return proj;
    }

    buildTest(name: string): MirProj {
        let entries = [];

        for (let [k, v] of this.arkProj.funcs) {
            // if (k === "com.example.myapplication.entry.ets.case.branch_loop.func_main_0:(any,any,any)") {
            if (k === name) {
                entries.push(k);
            }
        }
        let proj = new MirProj();
        for (let entry of entries) {
            proj.addModule(this.buildModule(entry));
        }
        return proj;
    }

    buildModule(entry: string): MirModule {
        let builder = new ModuleBuilder(this.arkProj);
        return builder.fromEntry(entry)
    }
}