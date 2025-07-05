import { CFG, Trap } from "../../core/CFG";
import { MirBlock as MirBlock } from "./MirBlock";
import { MirContext, MirLabel, MirValue } from "./Mir";
import { MirClass } from "./MirClass";
import { MirContextSymbol } from "./MirOp";

export class MirBody implements CFG<MirBlock> {
    private blocks_: MirBlock[];
    private traps_: MirTrap[];

    constructor() {
        this.blocks_ = [];
        this.traps_ = [];
    }

    get entry(): MirBlock {
        return this.blockOf("entry")!;
    }

    get exit(): MirBlock {
        return this.blockOf("exit")!;
    }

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
        return this.blocks_.find((v) => v.label === label);
    }

    addTrap(
        exception: string,
        tries: MirBlock[],
        catches: MirBlock[]
    ) {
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

export class MirFunc {
    private id_: number = 0;
    args: MirValue[] = [];
    parent?: MirFunc;
    name: string;
    body: MirBody;
    // defined classes in func
    classes: MirClass[] = [];
    // defined functions in func
    subFuncs: MirFunc[] = [];
    private mirContexts_: Map<MirContextSymbol, MirContext> = new Map();
    private str2Label_: Map<string, MirLabel> = new Map();

    constructor(name: string, id_: number) {
        this.id_ = id_;
        this.name = name;
        this.body = new MirBody();
    }

    push(block: MirBlock) {
        this.body.push(block);
    }

    addTrap(
        exception: string,
        tries: MirBlock[],
        catches: MirBlock[]
    ) {
        this.body.addTrap(exception, tries, catches);
    }

    getOrInitCtx(ctxName: MirContextSymbol): MirContext {
        if (!this.mirContexts_.has(ctxName)) {
            this.mirContexts_.set(ctxName, new MirContext(ctxName));
        }
        return this.mirContexts_.get(ctxName)!;
    }

    get blocks(): MirBlock[] {
        return this.body.blocks;
    }

    get traps(): MirTrap[] {
        return this.body.traps;
    }

    get mirContexts(): Map<MirContextSymbol, MirContext> {
        return this.mirContexts_;
    }

    get id(): number {
        return this.id_;
    }

    blockOf(label: string): MirBlock | undefined {
        return this.body.blockOf(label);
    }

    labelOf(label: string): MirLabel | undefined {
        return this.str2Label_.get(label);
    }

    addLabel(label: string, mirLabel: MirLabel) {
        this.str2Label_.set(label, mirLabel);
    }
}