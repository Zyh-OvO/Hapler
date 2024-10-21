import { Unit } from "../core/Unit";
import { ArkBin } from "./Ark";

export class MirInstinct extends Unit {
    withDefs_ = false;
    private name: string;
    constructor(name: string) {
        super([]);
        this.name = name;
    }
}

export class MirStr extends Unit {
    private value: string;
    constructor(value: string) {
        super([]);
        this.value = value;
    }
}

export class MirNum extends Unit {
    private value: number;
    constructor(value: number) {
        super([]);
        this.value = value;
    }
}

export class MirReg extends Unit {
    private index: number;
    constructor(index: number) {
        super([]);
        this.index = index;
    }
}

export class MirLexVar extends Unit {
    private name: string;
    constructor(name: string) {
        super([]);
        this.name = name;
    }
}

export class MirVar extends Unit {
    private value: string;
    constructor(value: string) {
        super([]);
        this.value = value;
    }
}

export class MirLabel extends Unit {
    private value: string;
    constructor(value: string) {
        super([]);
        this.value = value;
    }
}

export class MirCopy extends Unit {
    constructor( to: Unit, from: Unit) {
        super([to, from]);
    }
}

export class MirBin extends Unit {
    private op: ArkBin;
    constructor(op: ArkBin, left: Unit, right: Unit) {
        super([left, right]);
        this.op = op;
    }
}

export class MirCall extends Unit {
    constructor(args: Unit[]) {
        super(args);
    }
}