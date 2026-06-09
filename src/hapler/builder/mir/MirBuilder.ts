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
import { ProcessCreateIterResult } from '../../pass/mir/funcs/ProcessCreateIterResult';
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
import { ProcessForIn } from '../../pass/mir/funcs/ProcessForIn';
import { ProcessForOf } from '../../pass/mir/funcs/ProcessForOf';
import { DeadBlocks } from '../../pass/mir/funcs/DeadBlocks';
import { Mir2Text } from '../../pass/mir/funcs/Mir2Text';
import { Mir2Dot } from '../../pass/mir/funcs/Mir2Dot';
import { EnvNaming } from '../../pass/mir/funcs/EnvNaming';
import { HaplerConfigs } from '../../HaplerConfigs';
import { ReachDefWL } from '../../pass/mir/funcs/ReachDefWL';
import { FILE_FAILED_NOTATION } from '../../common/Const';

const logger = Logger.getLogger(LOG_MODULE_TYPE.HAPLER, 'MirBuilder');

export class MirBuilder {
    abcProj: AbcProj;

    constructor(abcProj: AbcProj) {
        this.abcProj = abcProj;
    }

    private passMgr():MirFuncPassMgr{
        // disable import warns
        if (false) {
            [Mir2Dot, Mir2Text, RemoveFakeCond, ReachDef];
        }
        const mgr = new MirFuncPassMgr([
            // // run reg pass
            // // reach def, mirreg -> phi -> copy
            // Mir2Text,
            // Mir2Dot,
            // ReachDef,
            ReachDefWL,
            // Mir2Text,
            // Mir2Text,
            // PhiElimination,
            PhiEliminationOneCopy,
            CheckRegExist,
            RemoveGlobalThis,
            RemoveContext,
            FindAllInstincts,
            // Mir2Dot,
            EnvNaming,
            ClassDefine,
            ClassPasses,
            ClassStatic,
            SuperReturnThis,
            BoolElimination,
            ArraySpread,
            // Mir2Dot,
            ObjectOperation,
            // Mir2Dot,
            AsyncMatching,
            ProcessForIn,
            ProcessForOf,
            ProcessCreateIterResult,
            DeadBlocks,
            // Mir2Text,
            FindAllConds,
            ReverseCond,
            SimplifyCond,
            // EnvNaming,
            // RemoveFakeCond,
            BlockNaming,
            LocalNaming,
            RemoveEmptyBlocks,
            MergeMirBlocks,
            RemoveEmptyTraps,
            // Mir2Text,
        ]);
        return mgr
    }

    iter(cb: (m:MirModule)=>void, start?:number, size?:number){
        const mgr = this.passMgr();
        // throw exception on build error
        const breakOnThrow = HaplerConfigs.BREAK_ON_THROW;
        for (let [key,] of Array.from(this.abcProj.modules).slice(start,size)) {
            try {
                logger.info(`abc at ${key}`);
                let module = this.buildModule(key, mgr);
                if (module) {
                    cb(module);
                }
            } catch (e) {
                logger.error(`${FILE_FAILED_NOTATION} mir at ${key} failed ${e}`);
                if (breakOnThrow) {
                    throw e;
                }
            }
        }
    }

    build(): MirProj {
        let proj = new MirProj();
        this.iter((m)=>{
            proj.addModule(m);
        })
        return proj;
    }

    buildTest(moduleName: string, mgr: MirFuncPassMgr): MirProj {
        let proj = new MirProj();

        for (let [key,] of this.abcProj.modules) {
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