import { RegState, BlockState } from '../../../builder/mir/Abc2Mir';
import { MirFunc } from '../../../model/mir/MirFunc';
import { MirPhi, MirReg, MirStmt, MirVar } from '../../../model/mir/Mir';
import { MirFuncArg, MirFuncPass, MirFuncCtx } from '../FuncPass';
import { DebugAsserts } from '../../../utils/DebugAsserts';
import { PhiSet } from './PhiElimination';
import Logger, { LOG_MODULE_TYPE } from '../../../../utils/logger';
import { MirBlock } from '../../../model/mir/MirBlock';
import { ReachDefArg } from './ReachDef';

const logger = Logger.getLogger(LOG_MODULE_TYPE.HAPLER, 'ReachDefWQ');

/**
 * A definition represented by a statement and its originating block.
 */
type Def = readonly [MirStmt, MirBlock];

/**
 * Reaching definitions for a single register at a block boundary.
 */
type RegDefs = Map<string, Def>;

/**
 * WorkList-based Reaching Definitions Analysis pass.
 *
 * This implementation uses a worklist algorithm instead of naive iteration.
 * The worklist tracks blocks that need reprocessing, improving efficiency
 * by only processing blocks when their predecessors' OUT sets change.
 *
 * Key optimizations over iterative approach:
 * - Only recompute IN/OUT for blocks whose predecessors changed
 * - Avoid scanning all blocks on every iteration
 * - Early termination when worklist becomes empty
 *
 * Dataflow equations:
 * - IN[B] = ⋃ OUT[P] for all predecessors P of B
 * - OUT[B] = (IN[B] - KILL[B]) ∪ GEN[B]
 *   (where KILL[B] clears defs for regs defined in B, and GEN[B] adds local defs)
 */
export class ReachDefWQ implements MirFuncPass<ReachDefArg, PhiSet> {
    get name(): string {
        return 'Reach definition analysis (WorkList)';
    }

    run(t: MirFunc, rdArg: ReachDefArg): PhiSet {
        const regCount = rdArg.blockStates[0].regs.getLength();
        const { blockRegs, inDefs } = this.analyzeWithWorkList(rdArg);

        const phiSet: PhiSet = new PhiSet();
        const reg2stmt = new Map<MirStmt, MirStmt>();
        const defs2phi = new Map<string, MirPhi>();

        blockRegs.forEach(blockReg => {
            for (let regIndex = 0; regIndex < regCount; regIndex++) {
                const reg = blockReg.uses[regIndex];
                if (!reg) continue;

                DebugAsserts.assert(reg instanceof MirReg, 'reg must be MirReg');
                let regInDefMap = inDefs.get(blockReg.block)![regIndex];

                // Resolve chained replacements through the mapping
                const resolvedMap = new Map<string, Def>();
                for (const [key, def] of regInDefMap) {
                    const resolvedDef = reg2stmt.has(def[0])
                        ? [reg2stmt.get(def[0])!, def[1]] as Def
                        : def;
                    resolvedMap.set(this.defKey(resolvedDef[0], resolvedDef[1]), resolvedDef);
                }
                regInDefMap = resolvedMap;

                if (regInDefMap.size === 0) {
                    logger.debug(`reg ${reg.id()} no use`);
                    blockReg.block.detach(reg);
                } else if (regInDefMap.size === 1) {
                    const [valStmt] = Array.from(regInDefMap.values())[0];
                    logger.debug(`reg ${reg.id()} replace to value ${valStmt.id()}`);
                    reg.replaceUsers(valStmt);
                    reg2stmt.set(reg, valStmt);
                    blockReg.block.remove(reg);
                } else {
                    if (reg.hasNoUser()) {
                        logger.debug(`reg ${reg.id()} no use, but may dom other reg`);
                    }

                    const keyUnion = this.serializeKeys(Array.from(regInDefMap.keys()));
                    let phiNode = defs2phi.get(keyUnion);
                    if (!phiNode) {
                        phiNode = new MirPhi(Array.from(regInDefMap.values()).map(
                            ([stmt, blk]) => [stmt, t.labelOf(blk.label)!]
                        ));
                        defs2phi.set(keyUnion, phiNode);
                    }

                    logger.debug(`reg ${reg.id()} replace to phi ${phiNode.id()}`);
                    reg.replaceUsers(phiNode);
                    blockReg.block.remove(reg);
                    phiSet.addPhi(phiNode);
                    reg2stmt.set(reg, phiNode);
                }
            }
        });

        return phiSet;
    }

    /**
     * Perform reaching definitions analysis using a worklist algorithm.
     *
     * The worklist contains blocks that need their IN/OUT recomputed.
     * A block is added to the worklist when any of its predecessors' OUT changes.
     *
     * @param rdArg Analysis argument containing block states.
     * @returns Block register states and IN definitions per block.
     */
    private analyzeWithWorkList(rdArg: ReachDefArg) {
        const blockRegs: RegState[] = rdArg.blockStates.map(bs => bs.regs);
        const regCount = rdArg.blockStates[0].regs.getLength();

        // Data structures for dataflow analysis
        const inDefs = new Map<MirBlock, RegDefs[]>();
        const outDefs = new Map<MirBlock, RegDefs[]>();
        const gens = new Map<MirBlock, boolean[]>();
        const blockRegMap = new Map<MirBlock, RegState>();

        // Initialize data structures for each block
        for (const blockReg of blockRegs) {
            const block = blockReg.block;
            blockRegMap.set(block, blockReg);

            // IN[B] starts empty
            inDefs.set(block, Array.from({ length: regCount }, () => new Map()));

            // OUT[B] starts with GEN[B] (local definitions only)
            const outArr: RegDefs[] = Array.from({ length: regCount }, () => new Map());
            const defs = blockReg.defs;
            const gen: boolean[] = new Array(regCount).fill(false);

            for (let i = 0; i < regCount; i++) {
                if (defs[i]) {
                    outArr[i].set(this.defKey(defs[i], block), [defs[i], block]);
                    gen[i] = true;
                }
            }
            outDefs.set(block, outArr);
            gens.set(block, gen);
        }

        // Build a reverse mapping: for each block, track its successors
        // This allows efficient successor traversal when OUT changes
        const succs = new Map<MirBlock, Set<MirBlock>>();
        for (const [block, blockReg] of blockRegMap) {
            for (const pred of blockReg.prevs) {
                const predBlock = pred.block;
                if (!succs.has(predBlock)) {
                    succs.set(predBlock, new Set());
                }
                succs.get(predBlock)!.add(block);
            }
        }

        // Initialize worklist with all blocks (all need initial computation)
        const worklist = new Set<MirBlock>(blockRegMap.keys());

        // Process worklist until empty
        while (worklist.size > 0) {
            // Pop a block from the worklist
            const [block] = worklist;
            worklist.delete(block);

            const blockIn = inDefs.get(block)!;
            const blockOut = outDefs.get(block)!;
            const blockGen = gens.get(block)!;

            let changed = false;

            // Compute IN[block] as union of all predecessors' OUT
            for (let regIndex = 0; regIndex < regCount; regIndex++) {
                const prevOut = blockIn[regIndex];
                const newIn = new Map<string, Def>();

                for (const pred of blockRegMap.get(block)!.prevs) {
                    const predOut = outDefs.get(pred.block)![regIndex];
                    for (const [key, def] of predOut) {
                        newIn.set(key, def);
                    }
                }

                if (!this.mapsEqual(prevOut, newIn)) {
                    blockIn[regIndex] = newIn;
                    changed = true;
                }

                // Compute OUT[block] = (IN[block] - KILL) ∪ GEN
                // If GEN[reg] is false, then OUT = IN (no kill, just propagate)
                if (blockGen[regIndex]) {
                    // Reg is defined in this block: OUT contains only the local def
                    const localDef = blockRegMap.get(block)!.defs[regIndex];
                    if (localDef) {
                        const localMap = new Map<string, Def>();
                        localMap.set(this.defKey(localDef, block), [localDef, block]);
                        if (!this.mapsEqual(blockOut[regIndex], localMap)) {
                            blockOut[regIndex] = localMap;
                            changed = true;
                        }
                    }
                } else {
                    // Reg not defined in this block: OUT = IN (propagate incoming defs)
                    if (!this.mapsEqual(blockOut[regIndex], blockIn[regIndex])) {
                        blockOut[regIndex] = new Map(blockIn[regIndex]);
                        changed = true;
                    }
                }
            }

            // If OUT changed, add all successors to worklist for recomputation
            if (changed) {
                const blockSuccs = succs.get(block);
                if (blockSuccs) {
                    for (const succ of blockSuccs) {
                        worklist.add(succ);
                    }
                }
            }
        }

        return { blockRegs, inDefs };
    }

    /**
     * Checks if two definition maps are structurally equal.
     */
    private mapsEqual(a: RegDefs, b: RegDefs): boolean {
        if (a.size !== b.size) return false;
        for (const [key, [stmtA, blkA]] of a) {
            const valB = b.get(key);
            if (!valB || valB[0] !== stmtA || valB[1] !== blkA) {
                return false;
            }
        }
        return true;
    }

    /**
     * Generates a unique key for a (stmt, block) definition pair.
     */
    private defKey(stmt: MirStmt, block: MirBlock): string {
        return `${stmt.id()}@${block.label}`;
    }

    /**
     * Serializes an array of keys into a canonical sorted string.
     */
    private serializeKeys(keys: string[]): string {
        return keys.sort().join('|');
    }

    /**
     * Pipeline entry point.
     */
    pipe(obj: MirFunc, ctx: MirFuncCtx): void {
        const rdArg = ctx.args.take(ReachDefArg);
        if (!rdArg) {
            DebugAsserts.assert(false, 'must have blockReg ctx parameter');
            return;
        }
        const phiSet = this.run(obj, rdArg);
        ctx.args.set(PhiSet, phiSet);
    }
}
