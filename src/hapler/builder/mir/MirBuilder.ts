import { AbcProj } from '../../model/abc/AbcProj';
import { MirModule } from '../../model/mir/MirModule';
import { MirProj } from '../../model/mir/MirProj';
import { MirFuncPassMgr } from '../../pass/mir/FuncPass';
import { ArraySpread } from '../../pass/mir/funcs/ArraySpread';
import { AsyncMatching } from '../../pass/mir/funcs/AsyncMatching';
import { BlockNaming } from '../../pass/mir/funcs/BlockNaming';
import { BoolElimination } from '../../pass/mir/funcs/BoolElimination';
import { CheckRegExist } from '../../pass/mir/funcs/CheckRegExist';
import { ClassDefine } from '../../pass/mir/funcs/ClassDefine';
import { ClassPasses } from '../../pass/mir/funcs/ClassPasses';
import { FindAllInstincts } from '../../pass/mir/funcs/FindAllInstincts';
import { IteratorMatching } from '../../pass/mir/funcs/IteratorMatching';
import { LocalNaming } from '../../pass/mir/funcs/LocalNaming';
import { MergeMirBlocks } from '../../pass/mir/funcs/MergeMirBlocks';
import { ObjectOperation } from '../../pass/mir/funcs/ObjectOperation';
import { PhiEliminationOneCopy } from '../../pass/mir/funcs/PhiEliminationOneCopy';
import { ReachDef } from '../../pass/mir/funcs/ReachDef';
import { RemoveContext } from '../../pass/mir/funcs/RemoveContext';
import { RemoveEmptyBlocks } from '../../pass/mir/funcs/RemoveEmptyBlocks';
import { RemoveEmptyTraps } from '../../pass/mir/funcs/RemoveEmptyTraps';
import { RemoveGlobalThis } from '../../pass/mir/funcs/RemoveGlobalThis';
import { ReverseCond } from '../../pass/mir/funcs/ReverseCond';
import { SimplifyCond } from '../../pass/mir/funcs/SimplifyCond';
import { ModuleBuilder } from './ModuleBuilder';
import { SuperReturnThis } from '../../pass/mir/funcs/SuperReturnThis';
import { ClassStatic } from '../../pass/mir/funcs/ClassStatic';
import Logger, { LOG_MODULE_TYPE } from '../../../utils/logger';
import { FindAllConds } from '../../pass/mir/funcs/FindAllConds';
import { RemoveFakeCond } from '../../pass/mir/funcs/RemoveFakeCond';

const logger = Logger.getLogger(LOG_MODULE_TYPE.HAPLER, 'MirBuilder');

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
            // Mir2Text,
            ReachDef,
            // Mir2Text,
            // PhiElimination,
            PhiEliminationOneCopy,
            CheckRegExist,
            RemoveGlobalThis,
            RemoveContext,
            FindAllInstincts,
            SuperReturnThis,
            BoolElimination,
            ArraySpread,
            ObjectOperation,
            AsyncMatching,
            IteratorMatching,
            // Mir2Text,
            ClassDefine,
            ClassPasses,
            ClassStatic,
            FindAllConds,
            ReverseCond,
            SimplifyCond,
            RemoveFakeCond,
            BlockNaming,
            LocalNaming,
            RemoveEmptyBlocks,
            MergeMirBlocks,
            RemoveEmptyTraps,
            // Mir2Text,
        ]);
        // throw exception on build error
        const breakOnThrow = true;
        for (let [key, ] of this.abcProj.modules) {
            try {
                let module = this.buildModule(key, mgr);
                if (module) {
                    proj.addModule(module);
                }
            } catch (e) {
                logger.error(`pass ${key} failed ${e}`);
                if (breakOnThrow) {
                    throw e;
                }
            }
        }

        return proj;
    }

    buildTest(moduleName: string, mgr: MirFuncPassMgr): MirProj {
        let proj = new MirProj();

        for (let [key, ] of this.abcProj.modules) {
            if (key === moduleName) {
                proj.addModule(this.buildModule(key, mgr)!);
            }
        }

        return proj;
    }

    buildModule(moduleName: string, mgr: MirFuncPassMgr): MirModule | undefined {
        let mirModule = ModuleBuilder.fromModule(this.abcProj, moduleName, mgr);
        return mirModule;
    }
}