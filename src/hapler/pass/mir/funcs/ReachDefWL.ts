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
type DefinitionMap = Map<string, Definition>;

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
                    const key = DefinitionKey.create(defStmt, block);
                    outDefs[i].set(key.value, { stmt: defStmt, block });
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
        return Array.from({ length: this.regCount }, () => new Map());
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

/** Creates and compares definition keys */
class DefinitionKey {
    static create(stmt: MirStmt, block: MirBlock): DefinitionKey {
        return new DefinitionKey(`${stmt.id()}@${block.label}`);
    }

    private constructor(readonly value: string) {
    }

    /** Compare two keys for equality */
    equals(other: DefinitionKey): boolean {
        return this.value === other.value;
    }
}

/** Serializes multiple keys into a canonical sorted string */
class KeySerializer {
    static serialize(keys: string[]): string {
        return keys.sort().join('|');
    }
}

/** Compares two definition maps for equality */
class MapComparator {
    static equals(a: DefinitionMap, b: DefinitionMap): boolean {
        if (a.size !== b.size) return false;
        for (const [key, defA] of a) {
            const defB = b.get(key);
            if (!defB || defA.stmt !== defB.stmt || defA.block !== defB.block) {
                return false;
            }
        }
        return true;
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
        const unionMap = new Map<string, Definition>();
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
                newOutMaps.push(new Map(newOutMap)); // Create copy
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
        const result = new Map<string, Definition>();
        if (defStmt) {
            const key = DefinitionKey.create(defStmt, block);
            result.set(key.value, { stmt: defStmt, block });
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
    private readonly defs2phi = new Map<string, MirPhi>();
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
        const resolved = new Map<string, Definition>();
        for (const [key, def] of defMap) {
            const replacementDef = this.reg2stmt.has(def.stmt)
                ? { stmt: this.reg2stmt.get(def.stmt)!, block: def.block }
                : def;
            resolved.set(DefinitionKey.create(replacementDef.stmt, replacementDef.block).value, replacementDef);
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
        const keys = Array.from(defs.keys());
        const keyUnion = KeySerializer.serialize(keys);
        let phi = this.defs2phi.get(keyUnion);

        if (!phi) {
            const phiInputs = Array.from(defs.values()).map(
                (def) => [def.stmt, this.func.labelOf(def.block.label)!] as [MirStmt, MirLabel],
            );
            phi = new MirPhi(phiInputs);
            this.defs2phi.set(keyUnion, phi);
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
