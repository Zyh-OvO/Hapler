import { RegState, BlockState } from '../../../builder/mir/Abc2Mir';
import { MirFunc } from '../../../model/mir/MirFunc';
import { MirPhi, MirReg, MirStmt, MirVar } from '../../../model/mir/Mir';
import { MirFuncArg, MirFuncPass, MirFuncCtx } from '../FuncPass';
import { DebugAsserts } from '../../../utils/DebugAsserts';
import { PhiSet } from './PhiElimination';
import Logger, { LOG_MODULE_TYPE } from '../../../../utils/logger';
import { MirBlock } from '../../../model/mir/MirBlock';

const logger = Logger.getLogger(LOG_MODULE_TYPE.HAPLER, 'ReachDef');

/**
 * Argument class for Reach Definition Analysis pass.
 * Contains block states that hold register information for analysis.
 */
export class ReachDefArg implements MirFuncArg {
    private blockStates_: BlockState[];

    constructor() {
        this.blockStates_ = [];
    }

    /**
     * Adds a block state to the collection.
     * @param buildBlock The block state to add.
     */
    addBlockState(buildBlock: BlockState) {
        this.blockStates_.push(buildBlock);
    }

    /**
     * Gets all block states.
     * @returns Array of block states.
     */
    get blockStates(): BlockState[] {
        return this.blockStates_;
    }
}

/**
 * Reaching Definitions Analysis pass.
 *
 * This is a dataflow analysis that determines which definitions of variables
 * reach each point in the program. It's used for:
 * - Constant propagation
 * - Dead code elimination
 * - Register allocation
 *
 * The analysis iterates to a fixed point computing:
 * - IN[B]: Set of definitions that reach the beginning of block B
 * - OUT[B]: Set of definitions that reach the end of block B
 *   (OUT[B] = (IN[B] - KILL[B]) ∪ GEN[B])
 *
 * Based on the analysis results, registers can be:
 * 1. Eliminated if they have no use
 * 2. Replaced with a single value if only one definition reaches them
 * 3. Replaced with a PHI node if multiple definitions reach them
 */
export class ReachDef implements MirFuncPass<ReachDefArg, PhiSet> {
    /**
     * Gets the name of this analysis pass.
     * @returns The pass name.
     */
    get name(): string {
        return 'Reach definition analysis';
    }

    /**
     * Runs the reaching definitions analysis on a function.
     *
     * @param t The MIR function to analyze.
     * @param rdArg The argument containing block states for analysis.
     * @returns A PhiSet containing all PHI nodes created during analysis.
     */
    run(t: MirFunc, rdArg: ReachDefArg): PhiSet {
        const regCount = rdArg.blockStates[0].regs.getLength();
        const { blockRegs, inDefs } = this.iter(rdArg);

        // PHI nodes created during analysis
        let phiSet: PhiSet = new PhiSet();
        // Maps original registers to their replacement statements/values
        let reg2stmt = new Map<MirStmt, MirStmt>();
        // Caches PHI nodes by their unique key (union of incoming definitions)
        let defs2phi = new Map<string, MirPhi>();

        // Process each block's register uses
        blockRegs.forEach(blockReg => {
            for (let regIndex = 0; regIndex < regCount; regIndex++) {
                let reg = blockReg.uses[regIndex];
                if (reg) {
                    DebugAsserts.assert(reg instanceof MirReg, 'reg must be MirReg');
                    // Get reaching definitions for this register at this block
                    let regInDefMap = inDefs.get(blockReg.block)![regIndex];
                    // Resolve any chained replacements (reg -> stmt -> final stmt)
                    let regInArr = Array.from(regInDefMap.values()).map(([stmt, blk]) => reg2stmt.has(stmt) ? [reg2stmt.get(stmt)!, blk] : [stmt, blk]);
                    // Rebuild the map with resolved values
                    let newRegInDefMap = new Map<string, [MirStmt, MirBlock]>();
                    for (let [stmt, blk] of regInArr) {
                        let key = this.defKey(stmt as MirStmt, blk as MirBlock);
                        newRegInDefMap.set(key, [stmt as MirStmt, blk as MirBlock]);
                    }
                    regInDefMap = newRegInDefMap;

                    // Case 1: No definitions reach this register - eliminate it
                    if (regInDefMap.size === 0) {
                        logger.debug(`reg ${reg.id()} no use`);
                        blockReg.block.detach(reg);
                    } else if (regInDefMap.size === 1) {
                        // Case 2: Single definition reaches this register - replace with the value directly
                        let [valStmt, _] = Array.from(regInDefMap.values())[0];
                        valStmt = valStmt as MirStmt;
                        logger.debug(`reg ${reg.id()} replace to value ${valStmt.id()}`);
                        reg.replaceUsers(valStmt);
                        reg2stmt.set(reg, valStmt);
                        blockReg.block.remove(reg);
                    } else {
                        // Case 3: Multiple definitions reach this register - create or reuse a PHI node
                        if (reg.hasNoUser()) {
                            logger.debug(`reg ${reg.id()} no use, but may dom other reg`);
                        }

                        // Create a unique key from all incoming definitions
                        let keyUnion = this.serializeKeyArr(Array.from(regInDefMap.keys()));
                        // Check if we already have a PHI node for this combination of definitions
                        let phiNode = defs2phi.get(keyUnion);
                        if (!phiNode) {
                            phiNode = new MirPhi(Array.from(regInDefMap.values()).map(([stmt, blk]) => [stmt as MirStmt, t.labelOf((blk as MirBlock).label)!]));
                            defs2phi.set(keyUnion, phiNode);
                        }

                        logger.debug(`reg ${reg.id()} replace to phi ${phiNode.id()}`);
                        reg.replaceUsers(phiNode);
                        blockReg.block.remove(reg);
                        phiSet.addPhi(phiNode);
                        reg2stmt.set(reg, phiNode);
                    }
                }
            }
        });

        return phiSet;
    }

    /**
     * Iterative dataflow analysis to compute reaching definitions.
     *
     * Uses a worklist algorithm to iteratively compute IN and OUT sets for each block
     * until a fixed point is reached.
     *
     * @param rdArg The argument containing block states for analysis.
     * @returns Object containing blockRegs and inDefs (reaching definitions for each block).
     */
    private iter(rdArg: ReachDefArg) {
        // Collect all register states from blocks
        let blockRegs: RegState[] = [];
        for (let buildBlock of rdArg.blockStates) {
            blockRegs.push(buildBlock.regs);
        }

        let regCount = rdArg.blockStates[0].regs.getLength();

        // IN[B]: Definitions that reach the beginning of block B
        let inDefs: Map<MirBlock, Array<Map<string, [MirStmt, MirBlock]>>> = new Map();
        // OUT[B]: Definitions that reach the end of block B
        let outDefs: Map<MirBlock, Array<Map<string, [MirStmt, MirBlock]>>> = new Map();
        // GEN[B]: Definitions generated by block B (registers defined in this block)
        let gens: Map<MirBlock, Array<boolean>> = new Map();

        // Initialize data structures for each block
        blockRegs.forEach(blockReg => {
            let defs = blockReg.defs;
            // Initialize IN[B] as empty for all registers
            inDefs.set(blockReg.block, Array.from({ length: regCount }, () => new Map()));

            // Initialize OUT[B] with GEN[B]
            let outDefsArr: Array<Map<string, [MirStmt, MirBlock]>> = Array.from({ length: regCount }, () => new Map());
            for (let regIndex = 0; regIndex < regCount; regIndex++) {
                if (defs[regIndex]) {
                    outDefsArr[regIndex].set(this.defKey(defs[regIndex], blockReg.block), [defs[regIndex], blockReg.block]);
                }
            }
            outDefs.set(blockReg.block, outDefsArr);

            // Build GEN[B] array - true if register is defined in this block
            let gen = new Array(regCount).fill(false);
            for (let i = 0; i < regCount; i++) {
                if (defs[i]) {
                    gen[i] = true;
                }
            }
            gens.set(blockReg.block, gen);
        });

        // Iterate to fixed point
        let changed = true;
        while (changed) {
            changed = false;
            blockRegs.forEach(blockReg => {
                // Compute IN[block] as the union of OUT[pred] for all predecessors
                for (let regIndex = 0; regIndex < regCount; regIndex++) {
                    let in_ = new Map<string, [MirStmt, MirBlock]>();
                    blockReg.prevs.forEach((pred: RegState) => {
                        let regOutDef = outDefs.get(pred.block)![regIndex];
                        regOutDef.forEach((value, key) => {
                            in_.set(key, value);
                        });
                    });

                    // Check if IN[block] changed
                    if (!this.mapEquals(inDefs.get(blockReg.block)![regIndex], in_)) {
                        changed = true;
                        inDefs.get(blockReg.block)![regIndex] = in_;
                    }

                    // Compute OUT[block] = (IN[block] - KILL) ∪ GEN
                    // If GEN is false (not generated in this block), OUT = IN
                    if (!gens.get(blockReg.block)![regIndex]) {
                        outDefs.get(blockReg.block)![regIndex] = in_;
                    }
                }
            });
        }
        return { blockRegs, inDefs };
    }

    /**
     * Checks if two definition maps are equal.
     *
     * @param setA First map of definitions.
     * @param setB Second map of definitions.
     * @returns True if both maps have the same keys and values.
     */
    private mapEquals(setA: Map<string, [MirStmt, MirBlock]>, setB: Map<string, [MirStmt, MirBlock]>): boolean {
        if (setA.size !== setB.size) return false;
        for (const [key, valueA] of setA) {
            const valueB = setB.get(key);
            if (!valueB || valueA[0] !== valueB[0] || valueA[1] !== valueB[1]) {
                return false;
            }
        }
        return true;
    }

    /**
     * Generates a unique key for a definition (statement, block) pair.
     *
     * @param stmt The defining statement.
     * @param block The block containing the definition.
     * @returns A unique string key in format "stmtId@blockLabel".
     */
    private defKey(stmt: MirStmt, block: MirBlock): string {
        return `${stmt.id()}@${block.label}`;
    }

    /**
     * Serializes an array of keys into a single string.
     *
     * The keys are sorted to ensure consistency - different permutations
     * of the same keys will produce the same result.
     *
     * @param keys Array of definition keys.
     * @returns A pipe-separated string of sorted keys.
     */
    private serializeKeyArr(keys: string[]): string {
        return keys.sort().join('|');  // Sort to guarantee consistency
    }

    /**
     * Pipeline entry point for the reaching definitions pass.
     *
     * @param obj The MIR function to process.
     * @param ctx The function pass context containing arguments.
     */
    pipe(obj: MirFunc, ctx: MirFuncCtx): void {
        let rdArg = ctx.args.take(ReachDefArg);
        if (!rdArg) {
            DebugAsserts.assert(false, `must have blockReg ctx parameter`);
            return;
        }
        let phiSet = this.run(obj, rdArg);
        ctx.args.set(PhiSet, phiSet);
    }
}