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

export class MirVar extends Unit {
    private value: string;
    constructor(value: string) {
        super([]);
        this.value = value;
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