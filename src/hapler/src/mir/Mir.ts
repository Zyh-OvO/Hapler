import { Link } from "../core/Link";
import { Unit } from "../core/Unit";
import { ArkBin } from "./Ark";
import { ArkBlock } from "./ArkBlock";

export abstract class MirStmt extends Unit implements Link<MirStmt> {
    prev: Link<MirStmt>;
    next: Link<MirStmt>;
    block?: ArkBlock;
    constructor(uses: Unit[]) {
        super(uses);
        this.prev = this;
        this.next = this;
    }
}

export class MirInstinct extends Unit {
    withDefs_ = false;
    private name: string;
    constructor(name: string) {
        super([]);
        this.name = name;
    }
}

export class MirStr extends MirStmt {
    private value: string;
    constructor(value: string) {
        super([]);
        this.value = value;
    }
}

export class MirNum extends MirStmt {
    private value: number;
    constructor(value: number) {
        super([]);
        this.value = value;
    }
}

export class MirReg extends MirStmt {
    private index: number;
    constructor(index: number) {
        super([]);
        this.index = index;
    }
}

export class MirLexVar extends MirStmt {
    private name: string;
    constructor(name: string) {
        super([]);
        this.name = name;
    }
}

export class MirVar extends MirStmt {
    private value: string;
    constructor(value: string) {
        super([]);
        this.value = value;
    }
}

export class MirLabel extends MirStmt {
    private value: string;
    constructor(value: string) {
        super([]);
        this.value = value;
    }
}

export class MirCopy extends MirStmt {
    constructor(to: Unit, from: Unit) {
        super([to, from]);
    }
}

export class MirBin extends MirStmt {
    private op: ArkBin;
    constructor(op: ArkBin, left: Unit, right: Unit) {
        super([left, right]);
        this.op = op;
    }
}

export class MirCall extends MirStmt {
    constructor(args: Unit[]) {
        super(args);
    }
}

export class MirNone extends MirStmt {
    static undefined = new MirNone();
    static null = new MirNone();

    private constructor() {
        super([]);
    }
}

export class MirJmp extends MirStmt {
    private target: MirLabel;
    constructor(target: MirLabel) {
        super([target]);
        this.target = target;
    }
}