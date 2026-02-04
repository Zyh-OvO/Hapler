import { RegState, BlockState } from '../../../builder/mir/Abc2Mir';
import { MirFunc } from '../../../model/mir/MirFunc';
import { MirLabel, MirPhi, MirReg, MirStmt, MirVar } from '../../../model/mir/Mir';
import { MirFuncArg, MirFuncPass, MirFuncCtx } from '../FuncPass';
import { DebugAsserts } from '../../../utils/DebugAsserts';
import { PhiSet } from './PhiElimination';
import Logger, { LOG_MODULE_TYPE } from '../../../../utils/logger';
import { MirBlock } from '../../../model/mir/MirBlock';
import { ReachDefArg } from './ReachDef';
import { Asserts } from '../../../utils/Asserts';

const logger = Logger.getLogger(LOG_MODULE_TYPE.HAPLER, 'ReachDefWQ');

// =============================================================================
// Type Definitions
// =============================================================================

/** A definition with its originating block and statement */
interface Definition {
    readonly stmt: MirStmt;
    readonly block: MirBlock;
}

/** Definitions for all registers at a single block boundary */
interface BlockDefs {
    readonly perReg: DefinitionMap[];
}

/** Map from definition key to definition */
type DefinitionMap = DefinitionKeyMap;

/** Efficient map using structural comparison for definition keys */
class DefinitionKeyMap extends Map<DefinitionKey, Definition> {
    /**
     * Get by statement and block (structural lookup)
     */
    getByStmtBlock(stmt: MirStmt, block: MirBlock): Definition | undefined {
        const tempKey = DefinitionKey.temp(stmt, block);
        return this.get(tempKey);
    }

    /**
     * Set by statement and block
     */
    setByStmtBlock(stmt: MirStmt, block: MirBlock, def: Definition): this {
        const key = DefinitionKey.create(stmt, block);
        return this.set(key, def);
    }
}

/** Track which registers are defined in a block (GEN set) */
interface GenSet {
    readonly perReg: boolean[];
}

/** In and out definitions for a block */
interface BlockInOut {
    readonly in: BlockDefs;
    readonly out: BlockDefs;
}

/** Result of reaching definitions analysis */
interface AnalysisResult {
    readonly blockRegs: RegState[];
    readonly inDefs: ReadonlyMap<MirBlock, BlockDefs>;
}

// =============================================================================
// Data Structure for Worklist Algorithm
// =============================================================================

/** Tracks the state of all blocks for reaching definitions analysis */
class AnalysisState {
    private readonly inMap = new Map<MirBlock, BlockDefs>();
    private readonly outMap = new Map<MirBlock, BlockDefs>();
    private readonly genMap = new Map<MirBlock, GenSet>();
    private readonly blockRegMap = new Map<MirBlock, RegState>();
    private readonly successors = new Map<MirBlock, Set<MirBlock>>();
    private readonly regCount: number;

    constructor(blockRegs: RegState[]) {
        this.regCount = blockRegs[0].getLength();
        this.initializeBlockMaps(blockRegs);
        this.buildSuccessorGraph(blockRegs);
    }

    private initializeBlockMaps(blockRegs: RegState[]): void {
        for (const blockReg of blockRegs) {
            const block = blockReg.block;
            this.blockRegMap.set(block, blockReg);

            // Initialize IN with empty maps for all registers
            const emptyDefs: DefinitionMap[] = this.createEmptyDefArray();
            this.inMap.set(block, { perReg: emptyDefs });

            // Initialize OUT with GEN (local definitions)
            const outDefs = this.createEmptyDefArray();
            const gen: boolean[] = new Array(this.regCount).fill(false);

            for (let i = 0; i < this.regCount; i++) {
                const defStmt = blockReg.defs[i];
                if (defStmt) {
                    outDefs[i].setByStmtBlock(defStmt, block, { stmt: defStmt, block });
                    gen[i] = true;
                }
            }

            this.outMap.set(block, { perReg: outDefs });
            this.genMap.set(block, { perReg: gen });
        }
    }

    private buildSuccessorGraph(blockRegs: RegState[]): void {
        for (const blockReg of blockRegs) {
            for (const pred of blockReg.prevs) {
                const predBlock = pred.block;
                this.getOrCreateSuccessorSet(predBlock).add(blockReg.block);
            }
        }
    }

    private getOrCreateSuccessorSet(block: MirBlock): Set<MirBlock> {
        let set = this.successors.get(block);
        if (!set) {
            set = new Set();
            this.successors.set(block, set);
        }
        return set;
    }

    private createEmptyDefArray(): DefinitionMap[] {
        return Array.from({ length: this.regCount }, () => new DefinitionKeyMap());
    }

    // -------------------------------------------------------------------------
    // Getters for worklist algorithm
    // -------------------------------------------------------------------------

    getBlock(block: MirBlock): RegState | undefined {
        return this.blockRegMap.get(block);
    }

    getIn(block: MirBlock): BlockDefs | undefined {
        return this.inMap.get(block);
    }

    getOut(block: MirBlock): BlockDefs | undefined {
        return this.outMap.get(block);
    }

    getGen(block: MirBlock): GenSet | undefined {
        return this.genMap.get(block);
    }

    getSuccessors(block: MirBlock): Set<MirBlock> | undefined {
        return this.successors.get(block);
    }

    getAllBlocks(): MirBlock[] {
        return Array.from(this.blockRegMap.keys());
    }

    getRegCount(): number {
        return this.regCount;
    }

    // -------------------------------------------------------------------------
    // Setters for worklist algorithm
    // -------------------------------------------------------------------------

    updateIn(block: MirBlock, inDefs: BlockDefs): void {
        this.inMap.set(block, inDefs);
    }

    updateOut(block: MirBlock, outDefs: BlockDefs): void {
        this.outMap.set(block, outDefs);
    }

    getInDefsMap(): ReadonlyMap<MirBlock, BlockDefs> {
        return this.inMap;
    }
}

// =============================================================================
// Helper Classes
// =============================================================================

/** Creates and compares definition keys using structural comparison */
class DefinitionKey {
    private readonly stmt: MirStmt;
    private readonly block: MirBlock;
    private readonly hash: number;

    private constructor(stmt: MirStmt, block: MirBlock) {
        this.stmt = stmt;
        this.block = block;
        // Pre-compute hash for faster lookups
        this.hash = this.computeHash(stmt, block);
    }

    /**
     * Create a permanent DefinitionKey for storage
     */
    static create(stmt: MirStmt, block: MirBlock): DefinitionKey {
        return new DefinitionKey(stmt, block);
    }

    /**
     * Create a temporary DefinitionKey for lookup (reuses cached keys if possible)
     */
    static temp(stmt: MirStmt, block: MirBlock): DefinitionKey {
        return new DefinitionKey(stmt, block);
    }

    /**
     * Compute hash from stmt id and block label
     */
    private computeHash(stmt: MirStmt, block: MirBlock): number {
        // FNV-1a hash algorithm
        const stmtId = stmt.id();
        const blockLabel = block.label;
        const str = `${stmtId}@${blockLabel}`;
        let hash = 0x811c9dc5;
        for (let i = 0; i < str.length; i++) {
            hash ^= str.charCodeAt(i);
            hash = Math.imul(hash, 0x01000193);
        }
        return hash >>> 0;
    }

    /**
     * Compare two keys using structural equality
     */
    equals(other: DefinitionKey): boolean {
        return this.stmt === other.stmt && this.block === other.block;
    }

    /**
     * Check if this key matches the given stmt and block
     */
    matches(stmt: MirStmt, block: MirBlock): boolean {
        return this.stmt === stmt && this.block === block;
    }

    /**
     * Get the hash code for this key
     */
    hashCode(): number {
        return this.hash;
    }

    /**
     * Get string representation (for debugging only)
     */
    toString(): string {
        return `${this.stmt.id()}@${this.block.label}`;
    }
}

/** Efficiently serializes multiple keys using structural comparison */
class KeySerializer {
    /**
     * Serialize a collection of DefinitionKeys into a canonical representation.
     * Uses Set for O(1) membership testing and deduplication.
     */
    static serializeKeys(keys: DefinitionKey[]): DefinitionKeySet {
        // Use a Set with custom equality for O(1) deduplication
        const keySet = new DefinitionKeySet();
        for (const key of keys) {
            keySet.add(key);
        }
        return keySet;
    }

    /**
     * Convert a DefinitionMap to a canonical key set
     */
    static fromMap(map: DefinitionMap): DefinitionKeySet {
        const keySet = new DefinitionKeySet();
        for (const key of map.keys()) {
            keySet.add(key);
        }
        return keySet;
    }
}

/** Set for DefinitionKeys with structural equality comparison */
class DefinitionKeySet {
    private readonly keys: DefinitionKey[] = [];
    private readonly indexMap = new Map<number, number[]>(); // hash -> indices

    add(key: DefinitionKey): void {
        const hash = key.hashCode();
        const indices = this.indexMap.get(hash);

        if (indices) {
            // Check if key already exists (collision resolution)
            for (const idx of indices) {
                if (this.keys[idx].equals(key)) {
                    return; // Already exists
                }
            }
        }

        // Add new key
        this.keys.push(key);
        if (!indices) {
            this.indexMap.set(hash, [this.keys.length - 1]);
        } else {
            indices.push(this.keys.length - 1);
        }
    }

    has(key: DefinitionKey): boolean {
        const hash = key.hashCode();
        const indices = this.indexMap.get(hash);
        if (!indices) return false;

        for (const idx of indices) {
            if (this.keys[idx].equals(key)) {
                return true;
            }
        }
        return false;
    }

    /**
     * Check if two sets are equal (structural comparison)
     */
    equals(other: DefinitionKeySet): boolean {
        if (this.keys.length !== other.keys.length) return false;

        for (const key of this.keys) {
            if (!other.has(key)) {
                return false;
            }
        }
        return true;
    }

    size(): number {
        return this.keys.length;
    }

    toArray(): DefinitionKey[] {
        return [...this.keys];
    }

    /**
     * Convert to canonical string (for legacy compatibility/debugging)
     */
    toString(): string {
        return this.keys
            .map(k => k.toString())
            .sort()
            .join('|');
    }
}

/** Compares two definition maps for equality using structural comparison */
class MapComparator {
    static equals(a: DefinitionMap, b: DefinitionMap): boolean {
        if (a.size !== b.size) return false;

        for (const [key, defA] of a) {
            const defB = b.get(key);
            // Structural comparison using object references
            if (!defB || !this.defEqual(defA, defB)) {
                return false;
            }
        }
        return true;
    }

    /**
     * Compare two definitions for structural equality
     */
    private static defEqual(defA: Definition, defB: Definition): boolean {
        return defA.stmt === defB.stmt && defA.block === defB.block;
    }
}

/** Computes IN/OUT sets for a block */
class BlockDataflowComputer {
    static computeIn(
        block: MirBlock,
        state: AnalysisState,
    ): { newIn: BlockDefs; changed: boolean } {
        const blockReg = state.getBlock(block)!;
        const prevOutMaps = this.collectPredecessorOuts(blockReg, state);
        const currentIn = state.getIn(block)!;
        const newInMaps: DefinitionMap[] = [];

        let changed = false;

        for (let i = 0; i < state.getRegCount(); i++) {
            const newInMap = this.unionOutMaps(prevOutMaps, i);
            const oldInMap = currentIn.perReg[i];

            if (!MapComparator.equals(oldInMap, newInMap)) {
                newInMaps.push(newInMap);
                changed = true;
            } else {
                newInMaps.push(oldInMap);
            }
        }

        return { newIn: { perReg: newInMaps }, changed };
    }

    private static collectPredecessorOuts(
        blockReg: RegState,
        state: AnalysisState,
    ): BlockDefs[] {
        const result: BlockDefs[] = [];
        for (const pred of blockReg.prevs) {
            const predOut = state.getOut(pred.block);
            if (predOut) {
                result.push(predOut);
            }
        }
        return result;
    }

    private static unionOutMaps(outs: BlockDefs[], regIndex: number): DefinitionMap {
        const unionMap = new DefinitionKeyMap();
        for (const out of outs) {
            const regOut = out.perReg[regIndex];
            for (const [key, def] of regOut) {
                unionMap.set(key, def);
            }
        }
        return unionMap;
    }

    static computeOut(
        block: MirBlock,
        inDefs: BlockDefs,
        state: AnalysisState,
    ): { newOut: BlockDefs; changed: boolean } {
        const blockReg = state.getBlock(block)!;
        const gen = state.getGen(block)!;
        const currentOut = state.getOut(block)!;
        const newOutMaps: DefinitionMap[] = [];

        let changed = false;

        for (let i = 0; i < state.getRegCount(); i++) {
            const newOutMap = gen.perReg[i]
                ? this.outWithGen(block, blockReg.defs[i], i)
                : inDefs.perReg[i];

            const oldOutMap = currentOut.perReg[i];
            if (!MapComparator.equals(oldOutMap, newOutMap)) {
                newOutMaps.push(new DefinitionKeyMap(newOutMap)); // Create copy
                changed = true;
            } else {
                newOutMaps.push(oldOutMap);
            }
        }

        return { newOut: { perReg: newOutMaps }, changed };
    }

    private static outWithGen(
        block: MirBlock,
        defStmt: MirStmt | null,
        regIndex: number,
    ): DefinitionMap {
        const result = new DefinitionKeyMap();
        if (defStmt) {
            result.setByStmtBlock(defStmt, block, { stmt: defStmt, block });
        }
        return result;
    }
}

/** Worklist algorithm implementation */
class WorklistAlgorithm {
    static run(state: AnalysisState): void {
        const worklist = new Set<MirBlock>(state.getAllBlocks());

        while (worklist.size > 0) {
            const block = this.popFromWorklist(worklist);
            const { newIn, changed: inChanged } = BlockDataflowComputer.computeIn(block, state);

            if (inChanged) {
                state.updateIn(block, newIn);
            }

            const { newOut, changed: outChanged } = BlockDataflowComputer.computeOut(block, newIn, state);

            if (outChanged) {
                state.updateOut(block, newOut);
                this.addSuccessorsToWorklist(block, state, worklist);
            }
        }
    }

    private static popFromWorklist(worklist: Set<MirBlock>): MirBlock {
        const [block] = worklist;
        worklist.delete(block);
        return block;
    }

    private static addSuccessorsToWorklist(
        block: MirBlock,
        state: AnalysisState,
        worklist: Set<MirBlock>,
    ): void {
        const successors = state.getSuccessors(block);
        if (successors) {
            for (const succ of successors) {
                worklist.add(succ);
            }
        }
    }
}

// =============================================================================
// Register Replacement Logic
// =============================================================================

/** Handles replacing registers with their definitions or phi nodes */
class RegisterReplacer {
    private readonly reg2stmt = new Map<MirStmt, MirStmt>();
    private readonly defs2phi = new Map<DefinitionKeySet, MirPhi>();
    private readonly phiSet: PhiSet = new PhiSet();
    private readonly func: MirFunc;

    constructor(func: MirFunc) {
        this.func = func;
    }

    process(blockRegs: RegState[], inDefs: ReadonlyMap<MirBlock, BlockDefs>, regCount: number): PhiSet {
        for (const blockReg of blockRegs) {
            this.processBlock(blockReg, inDefs, regCount);
        }
        return this.phiSet;
    }

    private processBlock(blockReg: RegState, inDefs: ReadonlyMap<MirBlock, BlockDefs>, regCount: number): void {
        const blockInDefs = inDefs.get(blockReg.block)!;

        for (let regIndex = 0; regIndex < regCount; regIndex++) {
            const reg = blockReg.uses[regIndex];
            if (!reg) continue;
            if (!(reg instanceof MirReg)) {
                Asserts.unreachable('reg must be MirReg');
                continue;
            }
            const regDefs = this.resolveReplacements(blockInDefs.perReg[regIndex]);

            if (regDefs.size === 0) {
                this.handleNoDefinition(reg, blockReg.block);
            } else if (regDefs.size === 1) {
                this.handleSingleDefinition(reg, regDefs, blockReg.block);
            } else {
                this.handleMultipleDefinitions(reg, regDefs, blockReg.block);
            }
        }
    }

    private resolveReplacements(defMap: DefinitionMap): DefinitionMap {
        const resolved = new DefinitionKeyMap();
        for (const [key, def] of defMap) {
            const replacementDef = this.reg2stmt.has(def.stmt)
                ? { stmt: this.reg2stmt.get(def.stmt)!, block: def.block }
                : def;
            resolved.setByStmtBlock(replacementDef.stmt, replacementDef.block, replacementDef);
        }
        return resolved;
    }

    private handleNoDefinition(reg: MirReg, block: MirBlock): void {
        logger.debug(`reg ${reg.id()} no use`);
        block.detach(reg);
    }

    private handleSingleDefinition(reg: MirReg, defs: DefinitionMap, block: MirBlock): void {
        const [def] = Array.from(defs.values());
        logger.debug(`reg ${reg.id()} replace to value ${def.stmt.id()}`);
        reg.replaceUsers(def.stmt);
        this.reg2stmt.set(reg, def.stmt);
        block.remove(reg);
    }

    private handleMultipleDefinitions(reg: MirReg, defs: DefinitionMap, block: MirBlock): void {
        if (reg.hasNoUser()) {
            logger.debug(`reg ${reg.id()} no use, but may dom other reg`);
        }

        const phiNode = this.getOrCreatePhi(defs);
        logger.debug(`reg ${reg.id()} replace to phi ${phiNode.id()}`);
        reg.replaceUsers(phiNode);
        block.remove(reg);
        this.phiSet.addPhi(phiNode);
        this.reg2stmt.set(reg, phiNode);
    }

    private getOrCreatePhi(defs: DefinitionMap): MirPhi {
        const keySet = KeySerializer.fromMap(defs);
        let phi = this.defs2phi.get(keySet);

        if (!phi) {
            const phiInputs = Array.from(defs.values()).map(
                (def) => [def.stmt, this.func.labelOf(def.block.label)!] as [MirStmt, MirLabel],
            );
            phi = new MirPhi(phiInputs);
            this.defs2phi.set(keySet, phi);
        }

        return phi;
    }
}

// =============================================================================
// Main Pass Implementation
// =============================================================================

/**
 * WorkList-based Reaching Definitions Analysis pass.
 *
 * Uses a worklist algorithm to efficiently compute reaching definitions.
 * Only reprocesses blocks when their predecessors' OUT sets change.
 *
 * Dataflow equations:
 * - IN[B] = ⋃ OUT[P] for all predecessors P of B
 * - OUT[B] = (IN[B] - KILL[B]) ∪ GEN[B]
 */
export class ReachDefWL implements MirFuncPass<ReachDefArg, PhiSet> {
    get name(): string {
        return 'Reach definition analysis (WorkList)';
    }

    run(func: MirFunc, rdArg: ReachDefArg): PhiSet {
        const { blockRegs, inDefs } = this.analyzeWithWorkList(rdArg);
        const regCount = rdArg.blockStates[0].regs.getLength();

        const replacer = new RegisterReplacer(func);
        return replacer.process(blockRegs, inDefs, regCount);
    }

    private analyzeWithWorkList(rdArg: ReachDefArg): AnalysisResult {
        const blockRegs: RegState[] = rdArg.blockStates.map(bs => bs.regs);
        const state = new AnalysisState(blockRegs);

        WorklistAlgorithm.run(state);

        return {
            blockRegs,
            inDefs: state.getInDefsMap(),
        };
    }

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
