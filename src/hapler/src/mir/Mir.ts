import { Link } from "../core/Link";
import { Unit } from "../core/Unit";
import { ArkBin, ArkInstinct } from "./Ark";
import { ArkBlock } from "./ArkBlock";
import { ArkFunc } from "./ArkFunc";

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

export class MirMeta extends MirStmt {
    withDefs_ = false;
    static UNDEFINED = new MirMeta("undefined");
    static NULL = new MirMeta("null");
    static GLOBAL = new MirMeta("globalThis");
    private name: string;
    private constructor(name: string) {
        super([]);
        this.name = name;
    }
}

// special inst used by runtime
export class MirInstinct extends Unit {
    private name: ArkInstinct;
    constructor(name: ArkInstinct, args: Unit[]) {
        super(args);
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

export class MirRet extends MirStmt {
    constructor(value: Unit) {
        super([value]);
    }
}

export class MirGoto extends MirStmt {
    constructor(target: MirLabel) {
        super([target]);
    }
}

export class MirCond extends MirStmt {
    constructor(cond: Unit, trueLabel: MirLabel, falseLabel: MirLabel) {
        super([cond, trueLabel, falseLabel]);
    }

    getCond(): Unit {
        return this.useAt(0)
    }
}

export class MirCall extends MirStmt {
    constructor(target: Unit, args: Unit[]) {
        super([target, ...args]);
    }
}

export class MirCallThis extends MirCall {
    constructor(target: Unit, this_: Unit, args: Unit[]) {
        super(target, [this_, ...args]);
    }
}

export class MirGet extends MirStmt {
    constructor(obj: Unit, key: Unit) {
        super([obj, key]);
    }
}

export class MirSet extends MirStmt {
    constructor(target: Unit, obj: Unit, key: Unit) {
        super([target, obj, key]);
    }
}

export class MirFunc extends MirStmt {
    private arkFunc: ArkFunc;
    constructor(arkFunc: ArkFunc) {
        super([]);
        this.arkFunc = arkFunc;
    }
    getArkFunc(): ArkFunc {
        return this.arkFunc;
    }
}