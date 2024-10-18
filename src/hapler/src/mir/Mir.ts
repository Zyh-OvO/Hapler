import { Unit } from "../core/Unit";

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

export class MirVar extends Unit {
    private value: string;
    constructor(value: string) {
        super([]);
        this.value = value;
    }
}

export class MirBin extends Unit {
    private value: string;
    constructor(value: string) {
        super([]);
        this.value = value;
    }
}

export class MirCall extends Unit {
    private left: Unit;
    private right: Unit;
    constructor(left: Unit, right: Unit) {
        super([left, right]);
        this.left = left;
        this.right = right;
    }
}