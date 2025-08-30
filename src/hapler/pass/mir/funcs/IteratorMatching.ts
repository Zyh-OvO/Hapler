import { MirAwait, MirCall, MirCond, MirCopy, MirGet, MirInstinct, MirObject, MirStmt, MirStr } from '../../../model/mir/Mir';
import { MirBlock } from "../../../model/mir/MirBlock";
import { MirFunc, MirTrap } from "../../../model/mir/MirFunc";
import { MirInstinctOp } from "../../../model/mir/MirOp";
import { DebugAsserts } from "../../../utils/DebugAsserts";
import { MirFuncPass, MirFuncPassCtx } from "../FuncPass";
import { InstinctSet } from "./FindAllInstincts";

import Logger, { LOG_MODULE_TYPE } from '../../../../utils/logger';
import { DeadBlocks } from './DeadBlocks';

const logger = Logger.getLogger(LOG_MODULE_TYPE.HAPLER, 'IteratorMatching');

export class IteratorMatching implements MirFuncPass {
    get name(): string {
        return "match iterator pattern";
    }

    run(t: MirFunc, ctx: MirFuncPassCtx): void {
        const instincts = ctx.args.get(InstinctSet)!;
        DebugAsserts.assert(instincts !== undefined, `must have instincts ctx parameter`);

        // process for-in iterator
        this.processForIn(t, instincts.get(MirInstinctOp.ForInIter), instincts.get(MirInstinctOp.ForInNext));
        // process for-of iterators
        this.processForOf(t, instincts.get(MirInstinctOp.ForOfIter));
        // process async for-of iterators
        this.processAsyncForOfIterators(t, instincts.get(MirInstinctOp.AsyncForOfIter));
        // Process other related instincts
        this.processCreateIterResult(instincts.get(MirInstinctOp.CreateIterResultObject));

        // 进行trap的调整后可能会产生新的dead block，再次进行调整
        let pass = new DeadBlocks();
        pass.run(t);
    }

    private processForIn(func: MirFunc, iters: MirInstinct[], nexts: MirInstinct[]): void {
        for (const iter of iters) {
            const block = iter.block;
            DebugAsserts.assert(block !== undefined, `ForInIter must have a block`);

            const trap = func.traps.filter(t => t.tries.length === 1 && t.tries[0] === block);
            if (trap.length === 0) {
                // trap里未找到，表示forIn所在的trap为空或不在任何trap里，无需继续删除trap
                // TODO: 需要判断未找到trap是否合理
                continue;
            }
            DebugAsserts.assert(trap.length === 1, `ForInIter must have a trap`);
            this.removeTrapAndCatches(func, trap[0]);

            this.replaceInstinctWithCall([iter], "Symbol.iterator");
        }
        this.replaceInstinctWithCall(nexts, "next");
    }

    private processForOf(func: MirFunc, iters: MirInstinct[]): void {
        // process for-of iterators
        this.processForOfLoops(func, iters);
        // process destruction iterators
        this.processDestruction(func, iters);
        // Replace the instinct with a standard method call
        this.replaceInstinctWithCall(iters, "Symbol.iterator");
    }

    /**
     * Processes for-of iterators: removes traps and replaces the instinct.
     */
    private processForOfLoops(func: MirFunc, iters: MirInstinct[]): void {
        for (const iter of iters) {
            let block = iter.block!;
            DebugAsserts.assert(block !== undefined, `ForOfIter must have a block`);
            if (block.nexts.length !== 1) {
                // TODO: 结合app样例代码，判断是否正常
                continue;
            }
            DebugAsserts.assert(block.nexts.length === 1, `ForOfIter block must have exactly one successor`);
            let nextBlock = block.nexts[0];
            if (nextBlock.prevs.length === 2) {
                this.removeTrapForIteratorPredecessor(func, iter, "ForOfIter");

                const nextCalls = this.findMethodCalls(iter, "next");
                for (const nextCall of nextCalls) {
                    const valueGets = this.findUsersOfType(nextCall, MirGet, u => this.isKey(u, "value"));
                    for (const valueGet of valueGets) {
                        this.removeTrapForValueGetSuccessor(func, valueGet, "ForOfIter");
                    }
                }
            }
        }
    }

    /**
     * Processes iterator patterns used in destructuring assignments by removing associated traps.
     */
    private processDestruction(func: MirFunc, iters: MirInstinct[]): void {
        for (const iter of iters) {
            let block = iter.block!;
            DebugAsserts.assert(block !== undefined, `ForOfIter must have a block`);
            if (block.nexts.length !== 1) {
                // TODO: 结合app样例代码，判断是否正常
                continue;
            }
            DebugAsserts.assert(block.nexts.length === 1, `ForOfIter block must have exactly one successor`);
            let nextBlock = block.nexts[0];

            if (nextBlock.prevs.length === 1) {
                const nextCalls = this.findMethodCalls(iter, "next");
                const returnCalls = this.findMethodCalls(iter, "return");

                for (const call of [...returnCalls, ...nextCalls]) {
                    this.removeTrapForCallPredecessor(func, call, "ForOfIterDestructuring");
                }
            }
        }
    }

    /**
     * Processes async for-of iterators: removes traps and replaces the instinct.
     */
    private processAsyncForOfIterators(func: MirFunc, iters: MirInstinct[]): void {
        for (const iter of iters) {
            this.removeTrapForIteratorPredecessor(func, iter, "AsyncForOfIter");

            const nextCalls = this.findMethodCalls(iter, "next");
            for (const nextCall of nextCalls) {
                const awaits = this.findUsersOfType(nextCall, MirAwait, u => u.promise() === nextCall);
                for (const awaitedResult of awaits) {
                    const valueGets = this.findUsersOfType(awaitedResult, MirGet, u => this.isKey(u, "value"));
                    for (const valueGet of valueGets) {
                        this.removeTrapForValueGetSuccessor(func, valueGet, "AsyncForOfIter");
                    }
                }
            }

            this.replaceInstinctWithCall([iter], "Symbol.asyncIterator");
        }
    }

    /**
     * Replaces an instinct with a method call (e.g., ForOfIter -> obj[Symbol.iterator]()).
     */
    private replaceInstinctWithCall(instincts: MirInstinct[], propertyName: string): void {
        for (const instinct of instincts) {
            const block = instinct.block!;
            DebugAsserts.assert(block !== undefined, `Instinct must have a block`);

            const propertyGet = new MirGet(instinct.args()[0], new MirStr(propertyName));
            const methodCall = new MirCall(propertyGet, []);

            instinct.replaceUsers(methodCall);
            block.replaceStmt(instinct, methodCall);
            instinct.remove();
        }
    }

    /**
     * Processes CreateIterResultObject instincts, replacing them with a MirObject.
     */
    private processCreateIterResult(results: MirInstinct[]): void {
        for (const res of results) {
            const block = res.block!;
            DebugAsserts.assert(block !== undefined, `CreateIterResultObject must have a block`);
            const iterObj = new MirObject([
                new MirStr("value"), res.args()[0],
                new MirStr("done"), res.args()[1]
            ]);
            res.replaceUsers(iterObj);
            block.replaceStmt(res, iterObj);
            res.remove();
        }
    }

    // --- Trap Removal Helpers ---

    private removeTrapForIteratorPredecessor(func: MirFunc, iter: MirInstinct, iterType: string): void {
        const block = iter.block!;
        DebugAsserts.assert(block !== undefined, `${iterType} must have a block`);

        DebugAsserts.assert(block.prevs.length === 1, `${iterType} must have exactly one predecessor`);
        const prevBlock = block.prevs[0];
        const trap = func.traps.filter(t => t.tries.length === 1 && t.tries[0] === prevBlock);
        if (trap.length === 0) {
            // trap未找到，表示forOf所在的trap为空，无需继续删除
            // TODO：判断这种情况是否真实存在，排除MirFunc生成错误的可能，存在场景 Demo app 115
            return;
        }
        DebugAsserts.assert(trap.length === 1, `${iterType} must have only one trap`);

        let stmts = Array.from(block.stmts());
        // Pattern: block contains only the iterator instinct and the subsequent 'next' property access.
        // It may also have a MirCopy stmt after pass PhiEliminationOneCopy
        DebugAsserts.assert(stmts.length === 2 || stmts.length === 3, `${iterType} block must have exactly two statements`);
        DebugAsserts.assert(stmts[0] === iter, `${iterType} must be the first statement`);
        DebugAsserts.assert(stmts[1] instanceof MirGet, `${iterType} must have a MirGet as the second statement`);
        DebugAsserts.assert((stmts[1] as MirGet).obj() === iter, `${iterType} must access the iterator itself`);
        DebugAsserts.assert(this.isKey(stmts[1] as MirGet, "next"), `${iterType} must access the 'next' property`);
        if (stmts.length === 3) {
            DebugAsserts.assert(stmts[2] instanceof MirCopy, `${iterType} the extra stmt must be MirCopy`);
        }

        // 只有forOf所在的try块存在时，此assert才成立，否则此处的prevBlock并非是forOf的try block，此断言检查则无意义
        DebugAsserts.assert(prevBlock.nexts.length === 1, `${iterType}'s predecessor must have exactly one successor`);
        this.removeTrapAndCatches(func, trap[0]);
    }

    private removeTrapForValueGetSuccessor(func: MirFunc, getValueStmt: MirGet, iterType: string): void {
        const block = getValueStmt.block!;
        DebugAsserts.assert(block !== undefined, `${iterType}'s value get must have a block`);

        let stmts = Array.from(block.stmts());
        // Pattern: block contains only the '.value' access statement.
        DebugAsserts.assert(stmts.length === 1, `${iterType}'s value get block must have exactly one statement`);
        DebugAsserts.assert(stmts[0] === getValueStmt, `${iterType}'s value get must be the only statement in its block`);

        DebugAsserts.assert(block.nexts.length === 1, `${iterType}'s value get block must have one successor`);
        const nextBlock = block.nexts[0];
        DebugAsserts.assert(nextBlock.prevs.length === 1, `${iterType}'s successor must have exactly one predecessor`);

        const trap = this.findOne(func.traps, t => t.tries.length >= 1 && t.tries[0] === nextBlock, `${iterType} must have a trap`);
        this.removeTrapAndCatches(func, trap);
    }

    private removeTrapForCallPredecessor(func: MirFunc, callStmt: MirCall, iterType: string): void {
        const block = callStmt.block!;
        DebugAsserts.assert(block !== undefined, `${iterType}'s call must have a block`);

        let stmts = Array.from(block.stmts());
        // Pattern: call is the first statement in its block, which has a single predecessor ending in a condition.
        DebugAsserts.assert(stmts[0] === callStmt, `${iterType}'s call must be the first statement in its block`);
        DebugAsserts.assert(block.prevs.length === 1, `${iterType}'s call block must have exactly one predecessor`);

        const prevBlock = block.prevs[0];
        let prevStmts = Array.from(prevBlock.stmts());
        if (!(prevStmts[prevStmts.length - 1] instanceof MirCond)) {
            // 这种情况不符合destruction的模式识别，直接退出，无需做任何处理
            return;
        }
        DebugAsserts.assert(prevStmts[prevStmts.length - 1] instanceof MirCond, `${iterType}'s predecessor must end with a condition statement`);
        const matchingTraps = func.traps.filter(trap => trap.tries.length >= 1 && trap.tries[0] === prevBlock);
        for (const trap of matchingTraps) {
            this.removeTrapAndCatches(func, trap);
        }
    }

    private removeTrapAndCatches(func: MirFunc, trap: MirTrap): void {
        const trapIndex = func.traps.indexOf(trap);
        DebugAsserts.assert(trapIndex > -1, `Trap must be in the function's trap list`);
        func.traps.splice(trapIndex, 1);
    }

    private removeBlock(func: MirFunc, block: MirBlock): void {
        // Unlink from predecessors and successors
        for (const prev of block.prevs) {
            prev.nexts = prev.nexts.filter(b => b !== block);
        }
        for (const next of block.nexts) {
            next.prevs = next.prevs.filter(b => b !== block);
        }
        // remove the block from the traps
        for (const trap of func.traps) {
            trap.tries = trap.tries.filter((v) => v !== block);
            trap.catches = trap.catches.filter((v) => v !== block);
        }
        // clear the block's nexts and prevs
        block.nexts = [];
        block.prevs = [];
        // remove the block's statements
        for (const stmt of [...block.stmts()]) {
            this.backTrackRemove(stmt as MirStmt);
        }
        // Remove from function's block list
        const blockIndex = func.blocks.indexOf(block);
        DebugAsserts.assert(blockIndex > -1, `Block must be in the function's block list`);
        func.blocks.splice(blockIndex, 1);
    }

    private backTrackRemove(stmt: MirStmt): void {
        if (stmt.cmpUserNum(0).gt()) {
            for (const user of [...stmt.userList()]) {
                this.backTrackRemove(user);
            }
        }
        if (stmt.block) {
            stmt.block.remove(stmt);
        } else {
            stmt.remove();
        }
    }

    // --- Utility Helpers ---

    /**
     * Finds all direct users of a statement that are of a specific type and match a predicate.
     */
    private findUsersOfType<T extends MirStmt>(
        stmt: MirStmt,
        type: new (...args: any[]) => T,
        predicate: (user: T) => boolean = () => true
    ): T[] {
        return stmt.userList().filter(user => user instanceof type && predicate(user as T)) as T[];
    }

    /**
     * Finds and returns a single element from an array that matches a predicate.
     * If it is nested try...catch, then there will be more than one trap found here, and should return the first one which is the actual trap.
     */
    private findOne<T>(items: readonly T[], predicate: (item: T) => boolean, errorMessage: string): T {
        const results = items.filter(predicate);
        DebugAsserts.assert(results.length > 0, errorMessage);
        return results[0];
    }

    /**
     * Checks if a MirGet statement accesses a property with the given key string.
     */
    private isKey(get: MirGet, key: string): boolean {
        const k = get.key();
        return k instanceof MirStr && k.value === key;
    }

    /**
     * Finds method calls on a given statement object (e.g., finds `next()` calls on an iterator `stmt`).
     */
    private findMethodCalls(stmt: MirStmt, methodName: string): MirCall[] {
        const gets = this.findUsersOfType(stmt, MirGet, u => this.isKey(u, methodName));
        return gets.flatMap(get =>
            this.findUsersOfType(get, MirCall, u => u.callee() === get)
        );
    }
}