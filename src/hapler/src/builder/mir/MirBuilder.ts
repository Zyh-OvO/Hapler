import { AbcProj } from "../../model/abc/AbcProj";
import { MirModule } from "../../model/mir/MirModule";
import { MirProj } from "../../model/mir/MirProj";
import { MirFuncPassMgr } from "../../pass/mir/FuncPass";
import { BlockNaming } from "../../pass/mir/funcs/BlockNaming";
import { ClassDefine } from "../../pass/mir/funcs/ClassDefine";
import { ClassPasses } from "../../pass/mir/funcs/ClassPasses";
import { LocalNaming } from "../../pass/mir/funcs/LocalNaming";
import { MergeMirBlocks } from "../../pass/mir/funcs/MergeMirBlocks";
import { Mir2Text } from "../../pass/mir/funcs/Mir2Text";
import { PhiElimination } from "../../pass/mir/funcs/PhiElimination";
import { ReachDef } from "../../pass/mir/funcs/ReachDef";
import { ModuleBuilder } from "./ModuleBuilder";

export class MirBuilder {
    abcProj: AbcProj;

    constructor(abcProj: AbcProj) {
        this.abcProj = abcProj;
    }

    build(): MirProj {
        let proj = new MirProj();
        let mgr = new MirFuncPassMgr([
            // // run reg pass
            // // reach def, mirreg -> phi -> copy
            Mir2Text,
            ReachDef,
            Mir2Text,
            PhiElimination,
            // MergeMirBlocks,
            Mir2Text,
            ClassDefine,
            BlockNaming,
            LocalNaming,
            Mir2Text,
            ClassPasses,
            // // general pass
            // ClassDefine,
        ]);
        for (let [key, module] of this.abcProj.modules) {
            proj.addModule(this.buildModule(key, mgr));
        }

        return proj;
    }

    buildTest(moduleName: string, mgr: MirFuncPassMgr): MirProj {
        let proj = new MirProj();

        for (let [key, module] of this.abcProj.modules) {
            if (key === moduleName) {
                proj.addModule(this.buildModule(key, mgr));
            }
        }

        return proj;
    }

    buildModule(moduleName: string, mgr: MirFuncPassMgr): MirModule {
        let mirModule: MirModule = ModuleBuilder.fromModule(this.abcProj, moduleName, mgr);
        return mirModule;
    }
}