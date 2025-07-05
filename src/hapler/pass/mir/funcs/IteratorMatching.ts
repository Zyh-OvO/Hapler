import { MirAwait, MirCall, MirGet, MirInstinct, MirObject, MirStmt, MirStr } from "../../../model/mir/Mir";
import { MirBlock } from "../../../model/mir/MirBlock";
import { MirFunc } from "../../../model/mir/MirFunc";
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
        let instincts = ctx.args.get(InstinctSet)!;
        DebugAsserts.assert(instincts !== undefined, `must have instincts ctx parameter`);

        let forInIters: MirInstinct[] = instincts.get(MirInstinctOp.ForInIter);
        let forInNexts: MirInstinct[] = instincts.get(MirInstinctOp.ForInNext);

        let forOfIters: MirInstinct[] = instincts.get(MirInstinctOp.ForOfIter);
        let asyncIters: MirInstinct[] = instincts.get(MirInstinctOp.AsyncForOfIter);
        let iterResults: MirInstinct[] = instincts.get(MirInstinctOp.CreateIterResultObject);

        // match for-in iterator: remove the trap corresponding to the iter and its catch blocks
        for (const iter of forInIters) {
            let block = iter.block!;
            DebugAsserts.assert(block !== undefined, `ForInIter must have a block`);
            let iterTrap;
            for (const trap of t.traps) {
                if (trap.tries.length === 1 && trap.tries[0] === block) {
                    DebugAsserts.assert(iterTrap === undefined, `ForInIter should only have one trap`);
                    iterTrap = trap;
                }
            }
            DebugAsserts.assert(iterTrap !== undefined, `ForInIter must have a trap`);
            for (const catchBlock of iterTrap!.catches) {
                this.removeBlock(t, catchBlock);
            }
            t.traps.splice(t.traps.indexOf(iterTrap!), 1);
        }

        // match for-in iterator: replace ForInIter with MirCall to Symbol.iterator
        for (const iter of forInIters) {
            let block = iter.block!;
            DebugAsserts.assert(block !== undefined, `ForInIter must have a block`);
            let iterGet = new MirGet(iter.args()[0], new MirStr("Symbol.iterator"));
            let iterCall = new MirCall(iterGet, []);
            iter.replaceUsers(iterCall);
            block.replaceStmt(iter, iterCall);
            iter.remove();
        }

        // match for-in iterator: replace ForInNext with MirCall to next
        for (const inNext of forInNexts) {
            let block = inNext.block!;
            DebugAsserts.assert(block !== undefined, `ForInNext must have a block`);
            let inNextGet = new MirGet(inNext.args()[0], new MirStr("next"));
            let inNextCall = new MirCall(inNextGet, []);
            inNext.replaceUsers(inNextCall);
            block.replaceStmt(inNext, inNextCall);
            inNext.remove();
        }

        // match for-of iterator: Remove the trap where the only predecessor basic block of ForOfIter resides, as well as the catch blocks within it.
        for (const iter of forOfIters) {
            let block = iter.block!;
            DebugAsserts.assert(block !== undefined, `ForOfIter must have a block`);
            DebugAsserts.assert(block.prevs.length === 1, `ForOfIter must have exactly one predecessor`);
            let prevBlock = block.prevs[0];
            DebugAsserts.assert(prevBlock.nexts.length === 1, `ForOfIter's predecessor must have exactly one successor`);

            let iterPreTrap;
            for (const trap of t.traps) {
                // if the trap's try block is the predecessor of ForOfIter, remove the trap
                if (trap.tries.length === 1 && trap.tries[0] === prevBlock) {
                    DebugAsserts.assert(iterPreTrap === undefined, `ForOfIter prev should only have one trap`);
                    iterPreTrap = trap;
                }
            }
            DebugAsserts.assert(iterPreTrap !== undefined, `ForOfIter must have a trap for its predecessor`);

            let catchBlocks = iterPreTrap!.catches;
            t.traps.splice(t.traps.indexOf(iterPreTrap!), 1);
            for (const catchBlock of catchBlocks) {
                this.removeBlock(t, catchBlock);
            }
        }

        // match for-of iterator: Remove the trap where the only successor basic block of ForOfIter.next().value resides, as well as the catch blocks within it.
        for (const iter of forOfIters) {
            let getNext;
            for (const user of iter.userList()) {
                if (user instanceof MirGet && user.key() instanceof MirStr && (user.key() as MirStr).value === "next") {
                    DebugAsserts.assert(getNext === undefined, `ForOfIter should only have one next get`);
                    getNext = user;
                }
            }
            DebugAsserts.assert(getNext !== undefined, `ForOfIter must have a next get`);

            let nextCall;
            for (const user of getNext!.userList()) {
                if (user instanceof MirCall && user.callee() === getNext) {
                    DebugAsserts.assert(nextCall === undefined, `ForOfIter's next get should only have one call`);
                    nextCall = user;
                }
            }
            DebugAsserts.assert(nextCall !== undefined, `ForOfIter's next get must have a call`);

            let getCallValue;
            for (const user of nextCall!.userList()) {
                if (user instanceof MirGet && user.key() instanceof MirStr && (user.key() as MirStr).value === "value") {
                    DebugAsserts.assert(getCallValue === undefined, `ForOfIter's next call should only have one value get`);
                    getCallValue = user;
                }
            }
            DebugAsserts.assert(getCallValue !== undefined, `ForOfIter's next call must have a value get`);

            let getCallValueBlock = getCallValue!.block!;
            DebugAsserts.assert(getCallValueBlock !== undefined, `ForOfIter's next call value get must have a block`);
            DebugAsserts.assert(getCallValueBlock.nexts.length === 1, `ForOfIter's next call value get must have exactly one successor`);
            let getCallValueBlockNext = getCallValueBlock.nexts[0];
            DebugAsserts.assert(getCallValueBlockNext.prevs.length === 1, `ForOfIter's next call value get's successor must have exactly one predecessor`);

            let getValueNextTrap;
            for (const trap of t.traps) {
                // if the trap's try block is the successor of ForOfIter's next call value get, remove the trap
                if (trap.tries.length >= 1 && trap.tries[0] === getCallValueBlockNext) {
                    DebugAsserts.assert(getValueNextTrap === undefined, `ForOfIter's next call value get's successor should only have one trap`);
                    getValueNextTrap = trap;
                }
            }
            DebugAsserts.assert(getValueNextTrap !== undefined, `ForOfIter's next call value get's successor must have a trap`);
            let catchBlocks = getValueNextTrap!.catches;
            t.traps.splice(t.traps.indexOf(getValueNextTrap!), 1);
            for (const catchBlock of catchBlocks) {
                this.removeBlock(t, catchBlock);
            }
        }

        // match for-of iterator: replace ForOfIter with MirCall to Symbol.iterator
        for (const iter of forOfIters) {
            let block = iter.block!;
            DebugAsserts.assert(block !== undefined, `ForOfIter must have a block`);
            let iterGet = new MirGet(iter.args()[0], new MirStr("Symbol.iterator"));
            let iterCall = new MirCall(iterGet, []);
            iter.replaceUsers(iterCall);
            block.replaceStmt(iter, iterCall);
            iter.remove();
        }

        // match async for-of iterator: Remove the trap where the only predecessor basic block of AsyncForOfIter resides, as well as the catch blocks within it.
        for (const iter of asyncIters) {
            let block = iter.block!;
            DebugAsserts.assert(block !== undefined, `AsyncForOfIter must have a block`);
            DebugAsserts.assert(block.prevs.length === 1, `AsyncForOfIter must have exactly one predecessor`);
            let prevBlock = block.prevs[0];
            DebugAsserts.assert(prevBlock.nexts.length === 1, `AsyncForOfIter's predecessor must have exactly one successor`);

            let iterPreTrap;
            for (const trap of t.traps) {
                // if the trap's try block is the predecessor of AsyncForOfIter, remove the trap
                if (trap.tries.length === 1 && trap.tries[0] === prevBlock) {
                    DebugAsserts.assert(iterPreTrap === undefined, `AsyncForOfIter prev should only have one trap`);
                    iterPreTrap = trap;
                }
            }
            DebugAsserts.assert(iterPreTrap !== undefined, `AsyncForOfIter must have a trap for its predecessor`);

            let catchBlocks = iterPreTrap!.catches;
            t.traps.splice(t.traps.indexOf(iterPreTrap!), 1);
            for (const catchBlock of catchBlocks) {
                this.removeBlock(t, catchBlock);
            }
        }

        // match async for-of iterator: Remove the trap where the only successor basic block of (await AsyncForOfIter.next()).value resides, as well as the catch blocks within it.
        for (const iter of asyncIters) {
            let getNext;
            for (const user of iter.userList()) {
                if (user instanceof MirGet && user.key() instanceof MirStr && (user.key() as MirStr).value === "next") {
                    DebugAsserts.assert(getNext === undefined, `AsyncForOfIter should only have one next get`);
                    getNext = user;
                }
            }
            DebugAsserts.assert(getNext !== undefined, `AsyncForOfIter must have a next get`);

            let nextCall;
            for (const user of getNext!.userList()) {
                if (user instanceof MirCall && user.callee() === getNext) {
                    DebugAsserts.assert(nextCall === undefined, `AsyncForOfIter's next get should only have one call`);
                    nextCall = user;
                }
            }
            DebugAsserts.assert(nextCall !== undefined, `AsyncForOfIter's next get must have a call`);

            let nextCallAwait;
            for (const user of nextCall!.userList()) {
                if (user instanceof MirAwait && user.promise() === nextCall) {
                    DebugAsserts.assert(nextCallAwait === undefined, `AsyncForOfIter's next call should only have one await`);
                    nextCallAwait = user;
                }
            }
            DebugAsserts.assert(nextCallAwait !== undefined, `AsyncForOfIter's next call must have an await`);

            let getCallAwaitValue;
            for (const user of nextCallAwait!.userList()) {
                if (user instanceof MirGet && user.key() instanceof MirStr && (user.key() as MirStr).value === "value") {
                    DebugAsserts.assert(getCallAwaitValue === undefined, `AsyncForOfIter's next call should only have one value get`);
                    getCallAwaitValue = user;
                }
            }
            DebugAsserts.assert(getCallAwaitValue !== undefined, `AsyncForOfIter's next call must have a value get`);

            let getCallAwaitValueBlock = getCallAwaitValue!.block!;
            DebugAsserts.assert(getCallAwaitValueBlock !== undefined, `AsyncForOfIter's next call value get must have a block`);
            DebugAsserts.assert(getCallAwaitValueBlock.nexts.length === 1, `AsyncForOfIter's next call value get must have exactly one successor`);
            let getCallAwaitValueBlockNext = getCallAwaitValueBlock.nexts[0];
            DebugAsserts.assert(getCallAwaitValueBlockNext.prevs.length === 1, `AsyncForOfIter's next call value get's successor must have exactly one predecessor`);

            let getValueNextTrap;
            for (const trap of t.traps) {
                // if the trap's try block is the successor of AsyncForOfIter's next call value get, remove the trap
                if (trap.tries.length >= 1 && trap.tries[0] === getCallAwaitValueBlockNext) {
                    DebugAsserts.assert(getValueNextTrap === undefined, `AsyncForOfIter's next call value get's successor should only have one trap`);
                    getValueNextTrap = trap;
                }
            }
            DebugAsserts.assert(getValueNextTrap !== undefined, `AsyncForOfIter's next call value get's successor must have a trap`);
            let catchBlocks = getValueNextTrap!.catches;
            t.traps.splice(t.traps.indexOf(getValueNextTrap!), 1);
            for (const catchBlock of catchBlocks) {
                this.removeBlock(t, catchBlock);
            }
        }

        // match async for-of iterator: replace AsyncForOfIter with MirCall to Symbol.asyncIterator
        for (const iter of asyncIters) {
            let block = iter.block!;
            DebugAsserts.assert(block !== undefined, `AsyncForOfIter must have a block`);
            let iterGet = new MirGet(iter.args()[0], new MirStr("Symbol.asyncIterator"));
            let iterCall = new MirCall(iterGet, []);
            iter.replaceUsers(iterCall);
            block.replaceStmt(iter, iterCall);
            iter.remove();
        }

        // match CreateIterResultObject: replace CreateIterResultObject with MirObject
        for (const res of iterResults) {
            let block = res.block!;
            DebugAsserts.assert(block !== undefined, `CreateIterResultObject must have a block`);
            let iterObj = new MirObject([new MirStr("value"), res.args()[0], new MirStr("done"), res.args()[1]]);
            res.replaceUsers(iterObj);
            block.replaceStmt(res, iterObj);
            res.remove();
        }
    }

    private removeBlock(t: MirFunc, block: MirBlock) {
        // remove the block from the predecessors and successors
        for (const prev of block.prevs) {
            prev.nexts = prev.nexts.filter((v) => v !== block);
        }
        for (const next of block.nexts) {
            next.prevs = next.prevs.filter((v) => v !== block);
        }
        // remove the block from the traps
        for (const trap of t.traps) {
            trap.tries = trap.tries.filter((v) => v !== block);
            trap.catches = trap.catches.filter((v) => v !== block);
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
}