/**
 * AsyncMatching.ts
 *
 * This file implements a compiler pass that matches and transforms async-await patterns
 * in the Mid-level Intermediate Representation (MIR). The pass identifies async functions
 * and transforms them by removing generator-related constructs and simplifying the control
 * flow to use native async/await semantics.
 *
 * The transformation process involves:
 * 1. Identifying async function entry points and await expressions
 * 2. Removing generator-specific instructions (suspend, resume, get resume mode)
 * 3. Replacing async function resolve/reject with direct return and throw
 * 4. Converting await expressions to native await instructions
 * 5. Cleaning up control flow by removing intermediate blocks
 */

import { MirAwait, MirInstinct, MirStmt, MirThrow } from '../../../model/mir/Mir';
import { MirBlock } from '../../../model/mir/MirBlock';
import { MirFunc, MirFuncFlag, MirTrap } from '../../../model/mir/MirFunc';
import { MirInstinctOp } from '../../../model/mir/MirOp';
import { DebugAsserts } from '../../../utils/DebugAsserts';
import { MirFuncPass, MirFuncCtx } from '../FuncPass';
import { InstinctSet } from './FindAllInstincts';
import Logger, { LOG_MODULE_TYPE } from '../../../../utils/logger';

const logger = Logger.getLogger(LOG_MODULE_TYPE.HAPLER, 'AsyncMatching');

/**
 * A compiler pass that transforms async-await patterns in MIR.
 *
 * This pass identifies functions using async/await syntax and transforms the
 * generator-based implementation into a simplified async representation by:
 * - Removing generator-specific instructions
 * - Replacing async function resolve/reject constructs
 * - Converting await expressions to native await statements
 * - Cleaning up control flow and removing intermediate blocks
 */
export class AsyncMatching implements MirFuncPass<InstinctSet> {
    /**
     * Returns the name of this compiler pass.
     * @returns The pass name as a string.
     */
    get name(): string {
        return 'match async-await pattern';
    }

    /**
     * Runs the async matching transformation on the given function.
     *
     * This method identifies async functions and performs a series of transformations:
     * 1. Marks the function as async
     * 2. Removes traps and blocks for async function rejection
     * 3. Removes throw blocks after await expressions
     * 4. Removes generator suspend and resume mode instructions
     * 5. Replaces async function resolve with direct return
     * 6. Converts await expressions to native await statements
     * 7. Replaces generator resume with corresponding await statements
     * 8. Removes async function enter instructions
     *
     * @param func - The MIR function to transform
     * @param instincts - Set of instinct instructions found in the function
     */
    run(func: MirFunc, instincts: InstinctSet): void {
        // Collect all async-related instinct instructions
        let asyncEnters: MirInstinct[] = instincts.get(MirInstinctOp.AsyncFunctionEnter);
        let awaits: MirInstinct[] = instincts.get(MirInstinctOp.AwaitExpression);
        let generatorSuspends: MirInstinct[] = instincts.get(MirInstinctOp.GeneratorSuspend);
        let generatorResumes: MirInstinct[] = instincts.get(MirInstinctOp.GeneratorResume);
        let getResumeModes: MirInstinct[] = instincts.get(MirInstinctOp.GetResumeMode);
        let resolves: MirInstinct[] = instincts.get(MirInstinctOp.AsyncFunctionResolve);
        let rejects: MirInstinct[] = instincts.get(MirInstinctOp.AsyncFunctionReject);

        // Skip transformation if this is not an async function
        if (asyncEnters.length === 0) {
            return;
        }
        // Mark the function as async
        func.addFlag(MirFuncFlag.Async);

        logger.debug(`AsyncMatching: remove trap`);

        // Step 1: Remove traps associated with async function rejection
        // Each AsyncFunctionReject is in a catch block that needs to be removed
        for (const reject of rejects) {
            let block = reject.block!;
            DebugAsserts.assert(block !== undefined, `AsyncFunctionReject must have a block`);

            // Find the trap that catches this rejection block
            let asyncTrap: MirTrap | undefined;
            for (const trap of func.traps) {
                // Check if this trap has exactly one catch block matching our reject block
                if (trap.catches.length === 1 && trap.catches[0] === block) {
                    DebugAsserts.assert(asyncTrap === undefined, `AsyncFunctionReject should only have one trap`);
                    asyncTrap = trap;
                }
            }
            DebugAsserts.assert(asyncTrap !== undefined, `AsyncFunctionReject must have a trap`);
            // Remove the trap from the function's trap list
            func.traps.splice(func.traps.indexOf(asyncTrap!), 1);
        }

        logger.debug(`AsyncMatching: remove AsyncFunctionReject's block`);

        // Step 2: Remove the blocks containing AsyncFunctionReject instructions
        for (const reject of rejects) {
            let block = reject.block!;
            DebugAsserts.assert(block !== undefined, `AsyncFunctionReject must have a block`);
            this.removeBlock(func, block);
        }

        logger.debug(`AsyncMatching: remove the successor block of AwaitExpression containing throw`);

        // Step 3: Remove throw blocks that follow await expressions
        // When an await expression is awaited and fails, a throw block is generated.
        // Since we're converting to native async/await, we can remove these blocks.
        for (const awaitStmt of awaits) {
            let block = awaitStmt.block!;
            DebugAsserts.assert(block !== undefined, `AwaitExpression must have a block`);
            DebugAsserts.assert(block.nexts.length === 2, `must be branch`);

            // The second successor is the throw block (error case)
            let next = block.nexts[1];
            let stmts = Array.from(next.stmts());

            // Verify that the last statement is a throw with generator resume
            DebugAsserts.assert(stmts[stmts.length - 1] instanceof MirThrow, `AwaitExpression must have a throw block`);
            let mirthrow = stmts[stmts.length - 1] as MirThrow;
            let awaitErr = mirthrow.error();
            DebugAsserts.assert(awaitErr instanceof MirInstinct && awaitErr.name === MirInstinctOp.GeneratorResume, `await throw must be generator resume`);

            this.removeBlock(func, next);
        }

        logger.debug(`AsyncMatching: remove GeneratorSuspend, GetResumeMode`);

        // Step 4: Remove generator suspend and get resume mode instructions
        // These are specific to generator implementation and not needed for native async/await
        let items = [...generatorSuspends, ...getResumeModes];
        for (const item of items) {
            let block = item.block!;
            DebugAsserts.assert(block !== undefined, `GeneratorSuspend/GetResumeMode must have a block`);
            this.backTrackRemove(item);
        }

        logger.debug(`AsyncMatching: replace AsyncFunctionResolve`);

        // Step 5: Replace AsyncFunctionResolve instructions with their return values
        // AsyncFunctionResolve(value) represents an async function returning a resolved value.
        // We replace it with just the value and remove the instruction.
        for (const resolve of resolves) {
            // Replace all uses of this resolve with its second argument (the return value)
            resolve.replaceUsers(resolve.args()[1]);
            let block = resolve.block!;
            DebugAsserts.assert(block !== undefined, `AsyncFunctionResolve must have a block`);
            block.remove(resolve);
        }

        logger.debug(`AsyncMatching: replace AwaitExpression`);

        // Step 6: Replace AwaitExpression instincts with native MirAwait instructions
        // AwaitExpression represents an await in the source code. Convert it to MIR await.
        for (const awaitStmt of awaits) {
            // Create a native MirAwait using the awaited value (second argument)
            let mirAwait = new MirAwait(awaitStmt.args()[1]);
            // Replace all uses of this await expression with the native await
            awaitStmt.replaceUsers(mirAwait);
            let block = awaitStmt.block!;
            DebugAsserts.assert(block !== undefined, `AwaitExpression must have a block`);
            // Replace the instruction in the block
            block.replaceStmt(awaitStmt, mirAwait);
            awaitStmt.remove();
        }

        logger.debug(`AsyncMatching: replace GeneratorResume`);

        // Step 7: Replace GeneratorResume instructions with their corresponding await values
        // GeneratorResume instructions receive values from resumed generator execution.
        // In async context, this corresponds to the result of an await.
        for (const resume of generatorResumes) {
            let corrAwait = resume.prev as MirStmt;
            DebugAsserts.assert(corrAwait instanceof MirAwait, `GeneratorResume's previous mirStmt must be MirAwait`);
            // Replace uses of resume with the corresponding await value
            resume.replaceUsers(corrAwait);
            this.backTrackRemove(resume);
        }

        logger.debug(`AsyncMatching: remove AsyncFunctionEnter`);

        // Step 8: Remove AsyncFunctionEnter instructions
        // These mark the entry point of async functions and are no longer needed
        // since we've marked the function with the Async flag.
        for (const asyncEnter of asyncEnters) {
            let block = asyncEnter.block!;
            DebugAsserts.assert(block !== undefined, `AsyncFunctionEnter must have a block`);
            this.backTrackRemove(asyncEnter);
        }
    }

    /**
     * Removes a basic block from the function's control flow graph.
     *
     * This method completely removes a block from the function by:
     * 1. Removing references from predecessor blocks
     * 2. Removing references from successor blocks
     * 3. Removing references from try/catch blocks in traps
     * 4. Removing all statements within the block
     * 5. Removing the block itself from the function's block list
     *
     * @param t - The function containing the block to remove
     * @param block - The block to remove
     */
    private removeBlock(t: MirFunc, block: MirBlock) {
        // Remove the block from all predecessors' successor lists
        for (const prev of block.prevs) {
            prev.nexts = prev.nexts.filter(v => v !== block);
        }
        // Remove the block from all successors' predecessor lists
        for (const next of block.nexts) {
            next.prevs = next.prevs.filter(v => v !== block);
        }

        // Remove the block from try/catch regions in all traps
        for (const trap of t.traps) {
            trap.tries = trap.tries.filter(v => v !== block);
            trap.catches = trap.catches.filter(v => v !== block);
        }

        // Clear the block's predecessor and successor lists
        block.nexts = [];
        block.prevs = [];

        // Remove all statements in the block
        for (const stmt of block.stmts()) {
            this.backTrackRemove(stmt as MirStmt);
        }

        // Remove the block from the function's block list
        t.blocks.splice(t.blocks.indexOf(block), 1);
    }

    /**
     * Recursively removes a statement and all its users from the IR.
     *
     * This method performs a depth-first removal: if the statement has any users,
     * those users are removed first (recursively). This ensures that all dependent
     * statements are cleaned up before removing the current statement.
     *
     * @param stmt - The statement to remove
     */
    private backTrackRemove(stmt: MirStmt) {
        // If this statement has users, remove them first
        if (stmt.cmpUserNum(0).gt()) {
            for (const user of stmt.userList()) {
                this.backTrackRemove(user);
            }
        }
        // Remove the statement from its block or globally
        if (stmt.block) {
            stmt.block.remove(stmt);
        } else {
            stmt.remove();
        }
    }

    /**
     * Entry point for the function pass pipeline.
     *
     * This method is called by the pass infrastructure to execute the
     * async matching transformation. It retrieves the instinct set from
     * the pass context and invokes the main transformation logic.
     *
     * @param obj - The MIR function to transform
     * @param ctx - The pass context containing the instinct set parameter
     */
    pipe(obj: MirFunc, ctx: MirFuncCtx): void {
        let instincts = ctx.args.get(InstinctSet);
        if (!instincts) {
            DebugAsserts.assert(false, `must have instincts ctx parameter`);
            return;
        }
        this.run(obj, instincts);
    }
}
