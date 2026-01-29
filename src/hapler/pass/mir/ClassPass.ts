import { AnyKey, AnyMap } from '../../core/AnyMap';
import { Pass } from '../../core/Pass';
import { MirClass } from '../../model/mir/MirClass';

export class MirClassPassMgr {
    private passes_: AnyKey<MirClassPass<any>>[] = [];

    constructor(passes: AnyKey<MirClassPass<any>>[]) {
        this.passes_ = passes;
    }

    get passes(): AnyKey<MirClassPass<any>>[] {
        return this.passes_;
    }
}

export class MirClassCtx {
    private args_: AnyMap<MirClassArg>;
    private mgr_: MirClassPassMgr;

    constructor(mgr: MirClassPassMgr) {
        this.args_ = new AnyMap();
        this.mgr_ = mgr;
    }

    get args(): AnyMap<MirClassArg> {
        return this.args_;
    }

    run(c: MirClass) {
        for (let Ptype of this.mgr_.passes) {
            let pass = new Ptype();
            pass.run(c, this);
        }
    }
};

export interface MirClassArg {
}

export interface MirClassPass<Arg = void, Ret = void> extends Pass<MirClass, Arg, Ret, MirClassCtx> {
}
