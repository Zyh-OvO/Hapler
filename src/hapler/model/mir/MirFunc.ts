import { CFG, Trap } from '../../core/CFG';
import { MirBlock as MirBlock } from './MirBlock';
import { MirContext, MirDefClass, MirLabel, MirLexVar, MirValue, MirVar } from './Mir';
import { MirContextSymbol } from './MirOp';
import { LexEnv } from '../../builder/mir/LexStack';

export class MirBody implements CFG<MirBlock> {
    private blocks_: MirBlock[];
    private traps_: MirTrap[];

    constructor() {
        this.blocks_ = [];
        this.traps_ = [];
    }

    get entry(): MirBlock {
        return this.blockOf('entry')!;
    }

    // get exit(): MirBlock {
    //     return this.blockOf('exit')!;
    // }

    get blocks(): MirBlock[] {
        return this.blocks_;
    }

    set blocks(blocks: MirBlock[]) {
        this.blocks_ = blocks;
    }

    get traps(): MirTrap[] {
        return this.traps_;
    }

    set traps(traps: MirTrap[]) {
        this.traps_ = traps;
    }

    push(block: MirBlock) {
        this.blocks_.push(block);
    }

    blockOf(label: string): MirBlock | undefined {
        return this.blocks_.find(v => v.label === label);
    }

    addTrap(
        exception: string,
        tries: MirBlock[],
        catches: MirBlock[]
    ): void {
        let mirTrap: MirTrap = new MirTrap(
            exception,
            tries,
            catches
        );
        this.traps_.push(mirTrap);
    }
}

export class MirTrap implements Trap<MirBlock> {
    private exception_: string;
    private tries_: MirBlock[];
    private catches_: MirBlock[];

    constructor(
        exception: string,
        tries: MirBlock[],
        catches: MirBlock[]
    ) {
        this.exception_ = exception;
        this.tries_ = tries;
        this.catches_ = catches;
    }

    get exception(): string {
        return this.exception_;
    }

    get tries(): MirBlock[] {
        return this.tries_;
    }

    get catches(): MirBlock[] {
        return this.catches_;
    }

    set tries(tries: MirBlock[]) {
        this.tries_ = tries;
    }

    set catches(catches: MirBlock[]) {
        this.catches_ = catches;
    }
}

export const enum MirFuncFlag {
    Func = 1 << 0,
    Async = 1 << 1,
    Static = 1 << 2,
}

export class MirFunc {
    public static readonly ParaStart = 3;
    private id_: number = 0;
    private args_: MirValue[];
    private parent_?: MirFunc;
    private name_: string;
    private origin_: string;
    private isEntry_: boolean = false;
    private flags_: number = MirFuncFlag.Func;
    private body_: MirBody;
    // defined classes in func
    private classes_: MirDefClass[] = [];
    // defined functions in func
    private subFuncs_: MirFunc[] = [];
    private mirContexts_: Map<MirContextSymbol, MirContext> = new Map();
    private str2Label_: Map<string, MirLabel> = new Map();
    private lexEnvs_: LexEnv[] = [];
    // variables defined by external functions used in this function
    private closures_: Set<MirLexVar> = new Set();
    // global variables used in this function
    private globals_: Set<MirVar> = new Set();

    constructor(name: string, id_: number, isEntry: boolean = false) {
        this.id_ = id_;
        this.name_ = name;
        this.origin_ = name;
        this.isEntry_ = isEntry;
        this.body_ = new MirBody();
        this.args_ = [
            this.getOrInitCtx(MirContextSymbol.FunctionObject),
            this.getOrInitCtx(MirContextSymbol.NewTarget),
            this.getOrInitCtx(MirContextSymbol.This),
        ];
    }

    addFlag(f: MirFuncFlag) {
        return this.flags_ = this.flags_ | f;
    }

    hasFlag(f: MirFuncFlag): boolean {
        return (this.flags_ & f) === f;
    }

    push(block: MirBlock) {
        this.body_.push(block);
    }

    addTrap(
        exception: string,
        tries: MirBlock[],
        catches: MirBlock[]
    ) {
        this.body_.addTrap(exception, tries, catches);
    }

    getOrInitCtx(ctxName: MirContextSymbol): MirContext {
        if (!this.mirContexts_.has(ctxName)) {
            this.mirContexts_.set(ctxName, new MirContext(ctxName));
        }
        return this.mirContexts_.get(ctxName)!;
    }

    get body(): MirBody {
        return this.body_;
    }

    get blocks(): MirBlock[] {
        return this.body_.blocks;
    }

    set blocks(blocks: MirBlock[]) {
        this.body_.blocks = blocks;
    }

    get traps(): MirTrap[] {
        return this.body_.traps;
    }

    set traps(traps: MirTrap[]) {
        this.body_.traps = traps;
    }

    get mirContexts(): Map<MirContextSymbol, MirContext> {
        return this.mirContexts_;
    }

    get id(): number {
        return this.id_;
    }

    get parent(): MirFunc | undefined {
        return this.parent_;
    }

    set parent(parent: MirFunc | undefined) {
        this.parent_ = parent;
    }

    get lexEnvs(): LexEnv[] {
        return this.lexEnvs_;
    }

    get args(): MirValue[] {
        return this.args_;
    }

    get name(): string {
        return this.name_;
    }

    set name(name: string) {
        this.name_ = name;
    }

    get classes(): MirDefClass[] {
        return this.classes_;
    }

    get subFuncs(): MirFunc[] {
        return this.subFuncs_;
    }

    removeSub(func: MirFunc) {
        let idx = this.subFuncs.findIndex((f) => f === func);
        if (idx >= 0) {
            this.subFuncs.splice(idx, 1);
        }
    }

    get closures(): Set<MirLexVar> {
        return this.closures_;
    }

    get globals(): Set<MirVar> {
        return this.globals_;
    }

    get isEntry(): boolean {
        return this.isEntry_;
    }

    blockOf(label: string): MirBlock | undefined {
        return this.body_.blockOf(label);
    }

    labelOf(label: string): MirLabel | undefined {
        return this.str2Label_.get(label);
    }

    addLabel(label: string, mirLabel: MirLabel) {
        this.str2Label_.set(label, mirLabel);
    }

    addLexEnv(env: LexEnv) {
        this.lexEnvs_.push(env);
    }

    addClosure(closure: MirLexVar) {
        this.closures_.add(closure);
    }

    addGlobal(global: MirVar) {
        this.globals_.add(global);
    }

    tryTrap(block: MirBlock): MirTrap | undefined {
        for (let trap of this.traps) {
            if (trap.tries.includes(block)) {
                return trap;
            }
        }
    }
}
