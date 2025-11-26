import { MirInstinct, MirObject, MirStr } from '../../../model/mir/Mir';
import { MirFunc } from '../../../model/mir/MirFunc';
import { MirInstinctOp } from '../../../model/mir/MirOp';
import { DebugAsserts } from '../../../utils/DebugAsserts';
import { MirFuncPass, MirFuncPassCtx } from '../FuncPass';
import { InstinctSet } from './FindAllInstincts';
import Logger, { LOG_MODULE_TYPE } from '../../../../utils/logger';

const logger = Logger.getLogger(LOG_MODULE_TYPE.HAPLER, 'ProcessCreateIterResult');

export class ProcessCreateIterResult implements MirFuncPass {
    get name(): string {
        return 'match ForIn pattern and process it';
    }

    run(mirFunc: MirFunc, ctx: MirFuncPassCtx): void {
        const instincts = ctx.args.get(InstinctSet)!;
        DebugAsserts.assert(instincts !== undefined, `must have instincts ctx parameters`);

        // process other related instincts
        this.processCreateIterResult(instincts.get(MirInstinctOp.CreateIterResultObject));
    }

    /*
     * Process ProcessCreateIterResult instincts, replacing them with a MirObject
     */
    private processCreateIterResult(results: MirInstinct[]): void {
        for (const res of results) {
            const block = res.block!;
            DebugAsserts.assert(block !== undefined, `CreateIterResultObject must have a block`);
            const iterObj = new MirObject([
                new MirStr('value'), res.args()[0],
                new MirStr('done'), res.args()[1]
            ]);
            res.replaceUsers(iterObj);
            block.replaceStmt(res, iterObj);
            res.remove();
        }
    }
}