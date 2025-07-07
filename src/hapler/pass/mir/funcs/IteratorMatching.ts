import { MirAwait, MirCall, MirGet, MirInstinct, MirObject, MirStmt, MirStr } from "../../../model/mir/Mir";
import { MirBlock } from "../../../model/mir/MirBlock";
import { MirFunc, MirTrap } from "../../../model/mir/MirFunc";
import { MirInstinctOp } from "../../../model/mir/MirOp";
import { DebugAsserts } from "../../../utils/DebugAsserts";
import { MirFuncPass, MirFuncPassCtx } from "../FuncPass";
import { InstinctSet } from "./FindAllInstincts";

import Logger, { LOG_MODULE_TYPE } from '../../../utils/logger';
const logger = Logger.getLogger(LOG_MODULE_TYPE.ABC2ARKIR, 'IteratorMatching');

export class IteratorMatching implements MirFuncPass {
    get name(): string {
        return "match iterator pattern";
    }

    run(t: MirFunc, ctx: MirFuncPassCtx): void {
        const instincts = ctx.args.get(InstinctSet)!;
        DebugAsserts.assert(instincts !== undefined, `must have instincts ctx parameter`);

        // process for-in iterator
        this.processForInIterators(t, instincts.get(MirInstinctOp.ForInIter));
        this.replaceInstinctWithCall(instincts.get(MirInstinctOp.ForInNext), "next");
        // process for-of iterators
        this.processForOfIterators(t, instincts.get(MirInstinctOp.ForOfIter));
        // process async for-of iterators
        this.processAsyncForOfIterators(t, instincts.get(MirInstinctOp.AsyncForOfIter));
        // Process other related instincts
        this.processCreateIterResult(instincts.get(MirInstinctOp.CreateIterResultObject));
    }

    /**
     * Processes for-in iterators: removes their trap and replaces the instinct.
     */
    private processForInIterators(func: MirFunc, iters: MirInstinct[]): void {
        for (const iter of iters) {
            const block = iter.block!;
            DebugAsserts.assert(block !== undefined, `ForInIter must have a block`);

            const matchingTraps = func.traps.filter(trap => trap.tries.length === 1 && trap.tries[0] === block);
            DebugAsserts.assert(matchingTraps.length === 1, `ForInIter must have a trap`);

            const trap = matchingTraps[0];
            this.removeTrapAndCatches(func, trap);

            // Replace the instinct with a standard method call
            this.replaceInstinctWithCall([iter], "Symbol.iterator");
        }
    }

    /**
     * Processes for-of iterators: removes traps and replaces the instinct.
     */
    private processForOfIterators(func: MirFunc, iters: MirInstinct[]): void {
        for (const iter of iters) {
            // Remove trap associated with the predecessor block
            this.removeTrapForIteratorPredecessor(func, iter, "ForOfIter");

            // Find the '.value' access chain: iter.next().value
            const nextGet = this.findUniqueUserOfType(iter, MirGet, u => this.isKey(u, "next"));
            DebugAsserts.assert(nextGet !== undefined, `ForOfIter must have a 'next' get`);
            const nextCall = this.findUniqueUserOfType(nextGet!, MirCall, u => u.callee() === nextGet);
            DebugAsserts.assert(nextCall !== undefined, `ForOfIter's 'next' get must have a call`);
            const valueGet = this.findUniqueUserOfType(nextCall!, MirGet, u => this.isKey(u, "value"));
            DebugAsserts.assert(valueGet !== undefined, `ForOfIter's next call must have a 'value' get`);

            // Remove trap associated with the successor of the '.value' get block
            this.removeTrapForValueGetSuccessor(func, valueGet!, "ForOfIter");

            // Replace the instinct with a standard method call
            this.replaceInstinctWithCall([iter], "Symbol.iterator");
        }
    }

    /**
     * Processes async for-of iterators: removes traps and replaces the instinct.
     */
    private processAsyncForOfIterators(func: MirFunc, iters: MirInstinct[]): void {
        for (const iter of iters) {
            // Remove trap associated with the predecessor block
            this.removeTrapForIteratorPredecessor(func, iter, "AsyncForOfIter");

            // Find the '.value' access chain: (await iter.next()).value
            const nextGet = this.findUniqueUserOfType(iter, MirGet, u => this.isKey(u, "next"));
            DebugAsserts.assert(nextGet !== undefined, `AsyncForOfIter must have a 'next' get`);
            const nextCall = this.findUniqueUserOfType(nextGet!, MirCall, u => u.callee() === nextGet);
            DebugAsserts.assert(nextCall !== undefined, `AsyncForOfIter's 'next' get must have a call`);
            const nextCallAwait = this.findUniqueUserOfType(nextCall!, MirAwait, u => u.promise() === nextCall);
            DebugAsserts.assert(nextCallAwait !== undefined, `AsyncForOfIter's next call must have an await`);
            const valueGet = this.findUniqueUserOfType(nextCallAwait!, MirGet, u => this.isKey(u, "value"));
            DebugAsserts.assert(valueGet !== undefined, `AsyncForOfIter's await must have a 'value' get`);

            // Remove trap associated with the successor of the '.value' get block
            this.removeTrapForValueGetSuccessor(func, valueGet!, "AsyncForOfIter");

            // Replace the instinct with a standard method call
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

    private removeTrapForIteratorPredecessor(func: MirFunc, iter: MirInstinct, iterType: string): void {
        const block = iter.block!;
        DebugAsserts.assert(block !== undefined, `${iterType} must have a block`);
        DebugAsserts.assert(block.prevs.length === 1, `${iterType} must have exactly one predecessor`);
        const prevBlock = block.prevs[0];
        DebugAsserts.assert(prevBlock.nexts.length === 1, `${iterType}'s predecessor must have exactly one successor`);

        const matchingTraps = func.traps.filter(trap => trap.tries.length === 1 && trap.tries[0] === prevBlock);
        DebugAsserts.assert(matchingTraps.length === 1, `ForInIter must have a trap`);

        const trap = matchingTraps[0];
        this.removeTrapAndCatches(func, trap);
    }

    private removeTrapForValueGetSuccessor(func: MirFunc, getValueStmt: MirGet, iterType: string): void {
        const block = getValueStmt.block!;
        DebugAsserts.assert(block !== undefined, `${iterType}'s value get must have a block`);
        DebugAsserts.assert(block.nexts.length === 1, `${iterType}'s value get block must have one successor`);
        const nextBlock = block.nexts[0];
        DebugAsserts.assert(nextBlock.prevs.length === 1, `${iterType}'s successor must have exactly one predecessor`);

        const matchingTraps = func.traps.filter(trap => trap.tries.length >= 1 && trap.tries[0] === nextBlock);
        DebugAsserts.assert(matchingTraps.length === 1, `ForInIter must have a trap`);

        const trap = matchingTraps[0];
        this.removeTrapAndCatches(func, trap);
    }

    private removeTrapAndCatches(func: MirFunc, trap: MirTrap): void {
        const trapIndex = func.traps.indexOf(trap);
        DebugAsserts.assert(trapIndex > -1, `Trap must be in the function's trap list`);
        func.traps.splice(trapIndex, 1);
        for (const catchBlock of trap.catches) {
            this.removeBlock(func, catchBlock);
        }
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

    private findUniqueUserOfType<T extends MirStmt>(
        stmt: MirStmt,
        type: new (...args: any[]) => T,
        predicate: (user: T) => boolean = () => true
    ): T | undefined {
        let foundUser: T | undefined;
        for (const user of stmt.userList()) {
            if (user instanceof type && predicate(user)) {
                DebugAsserts.assert(!foundUser, `Expected a unique user but found multiple for ${stmt}`);
                foundUser = user;
            }
        }
        return foundUser;
    }

    private isKey(get: MirGet, key: string): boolean {
        const k = get.key();
        return k instanceof MirStr && k.value === key;
    }
}