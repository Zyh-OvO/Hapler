import { AnyKey, AnyMap } from '../../core/AnyMap';
import { Pass } from '../../core/Pass';
import { MirFunc } from '../../model/mir/MirFunc';
import Logger, { LOG_MODULE_TYPE } from '../../../utils/logger';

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

export class MirFuncCtx {
    private args_: AnyMap<MirFuncArg>;
    private mgr_: MirFuncPassMgr;

    constructor(mgr: MirFuncPassMgr) {
        this.args_ = new AnyMap();
        this.mgr_ = mgr;
    }

    get args(): AnyMap<MirFuncArg> {
        return this.args_;
    }

    run(func: MirFunc) {
        for (let Ptype of this.mgr_.passes) {
            let pass = new Ptype();
            const [start_s, start_ns] = process.hrtime();
            pass.run(func, this);
            const [end_s, end_ns] = process.hrtime();
            logger.debug(`exit pass ${Ptype.name} cost ${end_s - start_s}.${end_ns - start_ns}`);
        }
    }
};

export interface MirFuncArg {
}

export interface MirFuncPass<Arg = MirFuncCtx, Ret = void> extends Pass<MirFunc, Arg, Ret, MirFuncCtx> {
}