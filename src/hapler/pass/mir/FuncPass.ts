import { AnyKey, AnyMap } from "../../core/AnyMap";
import { Pass } from "../../core/Pass";
import { MirFunc } from "../../model/mir/MirFunc";
import Logger, { LOG_MODULE_TYPE } from '../../../utils/logger';
import { process } from '../../../../tests/resources/Sdk/kits/@kit.ArkTS';

const logger = Logger.getLogger(LOG_MODULE_TYPE.HAPLER, 'FuncPass');

export class MirFuncPassMgr {
    private passes_: AnyKey<MirFuncPass<any>>[] = [];
    constructor(passes: AnyKey<MirFuncPass<any>>[]) {
        this.passes_ = passes;
    }

    get passes(): AnyKey<MirFuncPass<any>>[] {
        return this.passes_;
    }
};

export class MirFuncPassCtx {
    private args_: AnyMap<MirFuncArg>;
    private mgr_: MirFuncPassMgr;
    constructor(mgr: MirFuncPassMgr) {
        this.args_ = new AnyMap();
        this.mgr_ = mgr;
    }

    get args(): AnyMap<MirFuncArg> {
        return this.args_
    }

    run(t: MirFunc) {
        for (let Ptype of this.mgr_.passes) {
            let pass = new Ptype();
            const [start_s, start_ns] = process.hrtime();
            pass.run(t, this);
            const [end_s, end_ns] = process.hrtime();
            logger.info(`exit pass ${Ptype.name} cost ${end_s - start_s}.${end_ns - start_ns}`);
        }
    }
};
export interface MirFuncArg { }
export interface MirFuncPass<Ret = void> extends Pass<MirFunc, MirFuncPassCtx, Ret> { }