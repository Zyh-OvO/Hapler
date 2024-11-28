import { AbcProj } from "../../model/abc/AbcProj";
import { MirModule } from "../../model/mir/MirModule";
import { MirProj } from "../../model/mir/MirProj";
import { ModuleBuilder } from "./ModuleBuilder";

export class MirBuilder {
    abcProj: AbcProj;
    constructor(arkProj: AbcProj) {
        this.abcProj = arkProj;
    }
    build(): MirProj {
        let proj = new MirProj();

        for (let [key, module] of this.abcProj.modules) {
            proj.addModule(this.buildModule(key));
        }

        return proj;
    }

    buildTest(name: string): MirProj {
        let entries = [];

        for (let [k, v] of this.abcProj.funcs) {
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
        let builder = ModuleBuilder.fromModule(this.abcProj, entry);
        return builder;
    }
}