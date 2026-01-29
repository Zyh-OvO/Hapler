import { MirAwait, MirInstinct, MirStmt, MirThrow } from '../../../model/mir/Mir';
import { MirBlock } from '../../../model/mir/MirBlock';
import { MirFunc, MirFuncFlag, MirTrap } from '../../../model/mir/MirFunc';
import { MirInstinctOp } from '../../../model/mir/MirOp';
import { DebugAsserts } from '../../../utils/DebugAsserts';
import { MirFuncPass, MirFuncCtx } from '../FuncPass';
import { InstinctSet } from './FindAllInstincts';
import Logger, { LOG_MODULE_TYPE } from '../../../../utils/logger';

const logger = Logger.getLogger(LOG_MODULE_TYPE.HAPLER, 'AsyncMatching');

export class AsyncMatching implements MirFuncPass<InstinctSet> {
    get name(): string {
        return 'match async-await pattern';
    }

    run(func: MirFunc, instincts: InstinctSet): void {
        let asyncEnters: MirInstinct[] = instincts.get(MirInstinctOp.AsyncFunctionEnter);
        let awaits: MirInstinct[] = instincts.get(MirInstinctOp.AwaitExpression);
        let generatorSuspends: MirInstinct[] = instincts.get(MirInstinctOp.GeneratorSuspend);
        let generatorResumes: MirInstinct[] = instincts.get(MirInstinctOp.GeneratorResume);
        let getResumeModes: MirInstinct[] = instincts.get(MirInstinctOp.GetResumeMode);
        let resolves: MirInstinct[] = instincts.get(MirInstinctOp.AsyncFunctionResolve);
        let rejects: MirInstinct[] = instincts.get(MirInstinctOp.AsyncFunctionReject);

        if (asyncEnters.length === 0) {
            return;
        }
        func.addFlag(MirFuncFlag.Async);

        logger.debug(`AsyncMatching: remove trap`);
        // remove the trap corresponding to the catch containing only the basic block in which AsyncFunctionReject is located
        for (const reject of rejects) {
            let block = reject.block!;
            DebugAsserts.assert(block !== undefined, `AsyncFunctionReject must have a block`);
            let asyncTrap: MirTrap | undefined;
            for (const trap of func.traps) {
                if (trap.catches.length === 1 && trap.catches[0] === block) {
                    DebugAsserts.assert(asyncTrap === undefined, `AsyncFunctionReject should only have one trap`);
                    asyncTrap = trap;
                }
            }
            DebugAsserts.assert(asyncTrap !== undefined, `AsyncFunctionReject must have a trap`);
            func.traps.splice(func.traps.indexOf(asyncTrap!), 1);
        }

        logger.debug(`AsyncMatching: remove AsyncFunctionReject's block`);
        // remove the block in which AsyncFunctionReject is located
        for (const reject of rejects) {
            let block = reject.block!;
            DebugAsserts.assert(block !== undefined, `AsyncFunctionReject must have a block`);
            this.removeBlock(func, block);
        }

        logger.debug(`AsyncMatching: remove the successor block of AwaitExpression containing throw`);
        // remove the successor block of AwaitExpression containing throw
        for (const awaitStmt of awaits) {
            let block = awaitStmt.block!;
            DebugAsserts.assert(block !== undefined, `AwaitExpression must have a block`);
            DebugAsserts.assert(block.nexts.length === 2, `must be branch`);
            let next = block.nexts[1];
            let stmts = Array.from(next.stmts());
            DebugAsserts.assert(stmts[stmts.length - 1] instanceof MirThrow, `AwaitExpression must have a throw block`);
            let mirthrow = stmts[stmts.length - 1] as MirThrow;
            let awaitErr = mirthrow.error();
            DebugAsserts.assert(awaitErr instanceof MirInstinct && awaitErr.name === MirInstinctOp.GeneratorResume, `await throw must be generator resume`);
            this.removeBlock(func, next);
        }

        logger.debug(`AsyncMatching: remove GeneratorSuspend, GetResumeMode`);
        // remove GeneratorSuspend, GetResumeMode
        let items = [...generatorSuspends, ...getResumeModes];
        for (const item of items) {
            let block = item.block!;
            DebugAsserts.assert(block !== undefined, `GeneratorSuspend/GetResumeMode must have a block`);
            this.backTrackRemove(item);
        }

        logger.debug(`AsyncMatching: replace AsyncFunctionResolve`);
        // replace AsyncFunctionResolve with its second argument and remove AsyncFunctionResolve
        for (const resolve of resolves) {
            resolve.replaceUsers(resolve.args()[1]);
            let block = resolve.block!;
            DebugAsserts.assert(block !== undefined, `AsyncFunctionResolve must have a block`);
            block.remove(resolve);
        }

        logger.debug(`AsyncMatching: replace AwaitExpression`);
        // replace AwaitExpression with its second argument and remove AwaitExpression
        for (const awaitStmt of awaits) {
            let mirAwait = new MirAwait(awaitStmt.args()[1]);
            awaitStmt.replaceUsers(mirAwait);
            let block = awaitStmt.block!;
            DebugAsserts.assert(block !== undefined, `AwaitExpression must have a block`);
            block.replaceStmt(awaitStmt, mirAwait);
            awaitStmt.remove();
        }

        logger.debug(`AsyncMatching: replace GeneratorResume`);
        // replace GeneratorResume with MirAwait and remove GeneratorResume
        for (const resume of generatorResumes) {
            let corrAwait = resume.prev as MirStmt;
            DebugAsserts.assert(corrAwait instanceof MirAwait, `GeneratorResume's previous mirStmt must be MirAwait`);
            resume.replaceUsers(corrAwait);
            this.backTrackRemove(resume);
        }

        logger.debug(`AsyncMatching: remove AsyncFunctionEnter`);
        // remove AsyncFunctionEnter
        for (const asyncEnter of asyncEnters) {
            let block = asyncEnter.block!;
            DebugAsserts.assert(block !== undefined, `AsyncFunctionEnter must have a block`);
            this.backTrackRemove(asyncEnter);
        }
    }

    private removeBlock(t: MirFunc, block: MirBlock) {
        // remove the block from the predecessors and successors
        for (const prev of block.prevs) {
            prev.nexts = prev.nexts.filter(v => v !== block);
        }
        for (const next of block.nexts) {
            next.prevs = next.prevs.filter(v => v !== block);
        }
        // remove the block from the traps
        for (const trap of t.traps) {
            trap.tries = trap.tries.filter(v => v !== block);
            trap.catches = trap.catches.filter(v => v !== block);
        }
        // clear the block's nexts and prevs
        block.nexts = [];
        block.prevs = [];
        // remove the block's statements
        for (const stmt of block.stmts()) {
            this.backTrackRemove(stmt as MirStmt);
        }
        // remove the block from the function's blocks
        t.blocks.splice(t.blocks.indexOf(block), 1);
    }

    private backTrackRemove(stmt: MirStmt) {
        if (stmt.cmpUserNum(0).gt()) {
            for (const user of stmt.userList()) {
                this.backTrackRemove(user);
            }
        }
        if (stmt.block) {
            stmt.block.remove(stmt);
        } else {
            stmt.remove();
        }
    }

    pipe(obj: MirFunc, ctx: MirFuncCtx): void {
        let instincts = ctx.args.get(InstinctSet);
        if (!instincts) {
            DebugAsserts.assert(false, `must have instincts ctx parameter`);
            return;
        }
        this.run(obj, instincts);
    }
}
