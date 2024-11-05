import { AbcProj } from "../../abc/AbcProj";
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
        // for (let [k, v] of this.arkProj.funcs) {
        //     if (k.endsWith("func_main_0")) {
        //         entries.push(k);
        //     }
        // }

        // demo for demo_branch_loop
        for (let [k, v] of this.arkProj.funcs) {
            // if (k === "com.example.myapplication.entry.ets.case.branch_loop.func_main_0:(any,any,any)") {
            if (k === "com.example.myapplication.entry.ets.case.branch_loop.test:(any,any,any,any)") {
                entries.push(k);
            }
        }

        for (let entry of entries) {
            this.buildModule(entry);
        }
    }

    buildModule(entry: string) {
        let builder = new ModuleBuilder(this.arkProj);
        builder.fromEntry(entry)
    }
}