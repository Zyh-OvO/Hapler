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
        const asyncEnters = instincts.get(MirInstinctOp.AsyncFunctionEnter);
        // Skip transformation if this is not an async function
        if (asyncEnters.length === 0) {
            return;
        }
        const awaits = instincts.get(MirInstinctOp.AwaitExpression);
        const generatorSuspends = instincts.get(MirInstinctOp.GeneratorSuspend);
        const generatorResumes = instincts.get(MirInstinctOp.GeneratorResume);
        const getResumeModes = instincts.get(MirInstinctOp.GetResumeMode);
        const resolves = instincts.get(MirInstinctOp.AsyncFunctionResolve);
        const rejects = instincts.get(MirInstinctOp.AsyncFunctionReject);

        // Mark the function as async
        func.addFlag(MirFuncFlag.Async);

        // Step 1: Remove traps and blocks associated with async function rejection
        this.removeAsyncRejectTrapsAndBlocks(func, rejects);

        // Step 2: Remove throw blocks that follow await expressions
        this.removeAwaitThrowBlocks(func, awaits);

        // Step 3: Remove generator suspend and get resume mode instructions
        this.removeGeneratorInstructions(func, generatorSuspends, getResumeModes);

        // Step 4: Replace AsyncFunctionResolve instructions with their return values
        this.replaceAsyncResolves(resolves);

        // Step 5: Replace AwaitExpression instincts with native MirAwait instructions
        this.replaceAwaitExpressions(awaits);

        // Step 6: Replace GeneratorResume instructions with corresponding await values
        this.replaceGeneratorResumes(generatorResumes);

        // Step 7: Remove AsyncFunctionEnter instructions
        this.removeAsyncEnters(asyncEnters);
    }

    /**
     * Removes traps and blocks associated with AsyncFunctionReject instructions.
     *
     * Each AsyncFunctionReject is contained in a catch block that needs to be removed
     * along with its corresponding trap. This method:
     * 1. Finds the trap that catches the rejection block
     * 2. Removes the trap from the function
     * 3. Removes the rejection block from the CFG
     *
     * @param func - The MIR function to modify
     * @param rejects - List of AsyncFunctionReject instructions
     */
    private removeAsyncRejectTrapsAndBlocks(func: MirFunc, rejects: MirInstinct[]): void {
        logger.debug('AsyncMatching: remove trap');

        // Find and remove the trap for each AsyncFunctionReject
        for (const reject of rejects) {
            const block = reject.block!;
            DebugAsserts.assert(block !== undefined, `AsyncFunctionReject must have a block`);

            // Find the trap that catches this rejection block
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

        logger.debug('AsyncMatching: remove AsyncFunctionReject\'s block');

        // Remove the blocks containing AsyncFunctionReject instructions
        for (const reject of rejects) {
            const block = reject.block!;
            DebugAsserts.assert(block !== undefined, `AsyncFunctionReject must have a block`);
            this.removeBlock(func, block);
        }
    }

    /**
     * Removes throw blocks that follow await expressions.
     *
     * When an await expression fails, a throw block is generated containing a
     * GeneratorResume instruction. Since we're converting to native async/await,
     * these throw blocks are no longer needed and can be removed.
     *
     * @param func - The MIR function to modify
     * @param awaits - List of AwaitExpression instructions
     */
    private removeAwaitThrowBlocks(func: MirFunc, awaits: MirInstinct[]): void {
        logger.debug('AsyncMatching: remove the successor block of AwaitExpression containing throw');

        for (const awaitStmt of awaits) {
            const block = awaitStmt.block!;
            DebugAsserts.assert(block !== undefined, `AwaitExpression must have a block`);
            DebugAsserts.assert(block.nexts.length === 2, `must be branch`);

            // The second successor is the throw block (error case)
            const next = block.nexts[1];
            const stmts = Array.from(next.stmts());

            // Verify that the last statement is a throw with generator resume
            DebugAsserts.assert(stmts[stmts.length - 1] instanceof MirThrow, `AwaitExpression must have a throw block`);
            const mirthrow = stmts[stmts.length - 1] as MirThrow;
            const awaitErr = mirthrow.error();
            DebugAsserts.assert(
                awaitErr instanceof MirInstinct && awaitErr.name === MirInstinctOp.GeneratorResume,
                `await throw must be generator resume`
            );

            this.removeBlock(func, next);
        }
    }

    /**
     * Removes generator suspend and get resume mode instructions.
     *
     * These instructions are specific to generator implementation and are not needed
     * for native async/await semantics. Each instruction is removed along with all
     * its dependent statements via backTrackRemove.
     *
     * @param func - The MIR function to modify
     * @param generatorSuspends - List of GeneratorSuspend instructions
     * @param getResumeModes - List of GetResumeMode instructions
     */
    private removeGeneratorInstructions(
        func: MirFunc,
        generatorSuspends: MirInstinct[],
        getResumeModes: MirInstinct[]
    ): void {
        logger.debug('AsyncMatching: remove GeneratorSuspend, GetResumeMode');

        const items = [...generatorSuspends, ...getResumeModes];
        for (const item of items) {
            const block = item.block!;
            DebugAsserts.assert(block !== undefined, `GeneratorSuspend/GetResumeMode must have a block`);
            this.backTrackRemove(item);
        }
    }

    /**
     * Replaces AsyncFunctionResolve instructions with their return values.
     *
     * AsyncFunctionResolve(value) represents an async function returning a resolved value.
     * We replace all uses of the resolve instruction with its second argument (the return value)
     * and then remove the resolve instruction from the block.
     *
     * @param resolves - List of AsyncFunctionResolve instructions
     */
    private replaceAsyncResolves(resolves: MirInstinct[]): void {
        logger.debug('AsyncMatching: replace AsyncFunctionResolve');

        for (const resolve of resolves) {
            // Replace all uses of this resolve with its second argument (the return value)
            resolve.replaceUsers(resolve.args()[1]);
            const block = resolve.block!;
            DebugAsserts.assert(block !== undefined, `AsyncFunctionResolve must have a block`);
            block.remove(resolve);
        }
    }

    /**
     * Replaces AwaitExpression instincts with native MirAwait instructions.
     *
     * AwaitExpression represents an await in the source code. We convert it to MIR await by:
     * 1. Creating a native MirAwait using the awaited value (second argument)
     * 2. Replacing all uses of the await expression with the native await
     * 3. Replacing the instruction in the block
     *
     * @param awaits - List of AwaitExpression instructions
     */
    private replaceAwaitExpressions(awaits: MirInstinct[]): void {
        logger.debug('AsyncMatching: replace AwaitExpression');

        for (const awaitStmt of awaits) {
            // Create a native MirAwait using the awaited value (second argument)
            const mirAwait = new MirAwait(awaitStmt.args()[1]);
            // Replace all uses of this await expression with the native await
            awaitStmt.replaceUsers(mirAwait);
            const block = awaitStmt.block!;
            DebugAsserts.assert(block !== undefined, `AwaitExpression must have a block`);
            // Replace the instruction in the block
            block.replaceStmt(awaitStmt, mirAwait);
            awaitStmt.remove();
        }
    }

    /**
     * Replaces GeneratorResume instructions with their corresponding await values.
     *
     * GeneratorResume instructions receive values from resumed generator execution.
     * In async context, this corresponds to the result of an await. We replace uses
     * of the resume with the corresponding MirAwait value and remove the resume instruction.
     *
     * @param generatorResumes - List of GeneratorResume instructions
     */
    private replaceGeneratorResumes(generatorResumes: MirInstinct[]): void {
        logger.debug('AsyncMatching: replace GeneratorResume');

        for (const resume of generatorResumes) {
            const corrAwait = resume.prev as MirStmt;
            DebugAsserts.assert(corrAwait instanceof MirAwait, `GeneratorResume's previous mirStmt must be MirAwait`);
            // Replace uses of resume with the corresponding await value
            resume.replaceUsers(corrAwait);
            this.backTrackRemove(resume);
        }
    }

    /**
     * Removes AsyncFunctionEnter instructions.
     *
     * These mark the entry point of async functions and are no longer needed
     * since we've marked the function with the Async flag. Each instruction
     * is removed along with all its dependent statements via backTrackRemove.
     *
     * @param asyncEnters - List of AsyncFunctionEnter instructions
     */
    private removeAsyncEnters(asyncEnters: MirInstinct[]): void {
        logger.debug('AsyncMatching: remove AsyncFunctionEnter');

        for (const asyncEnter of asyncEnters) {
            const block = asyncEnter.block!;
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
     * @param func - The function containing the block to remove
     * @param block - The block to remove
     */
    private removeBlock(func: MirFunc, block: MirBlock): void {
        // Remove the block from all predecessors' successor lists
        for (const prev of block.prevs) {
            prev.nexts = prev.nexts.filter(v => v !== block);
        }
        // Remove the block from all successors' predecessor lists
        for (const next of block.nexts) {
            next.prevs = next.prevs.filter(v => v !== block);
        }

        // Remove the block from try/catch regions in all traps
        for (const trap of func.traps) {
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
        func.blocks.splice(func.blocks.indexOf(block), 1);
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
    private backTrackRemove(stmt: MirStmt): void {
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
        const instincts = ctx.args.get(InstinctSet);
        if (!instincts) {
            DebugAsserts.assert(false, `must have instincts ctx parameter`);
            return;
        }
        this.run(obj, instincts);
    }
}
