import { Link } from "../core/Link";
import { Unit } from "../core/Unit";
import { ArkBin, ArkInstinct } from "./Ark";
import { ArkBlock } from "./ArkBlock";
import { ArkClass } from "./ArkClass";
import { ArkFunc } from "./ArkFunc";

export abstract class MirStmt extends Unit<MirStmt> implements Link<MirStmt> {
    prev: Link<MirStmt>;
    next: Link<MirStmt>;
    block?: ArkBlock;
    isJmp: boolean;
    constructor(uses: MirStmt[], isJmp = false) {
        super(uses);
        this.prev = this;
        this.next = this;
        this.isJmp = isJmp;
    }
    abstract format(fmt: MirFmt): string;
    useAt(index: number): MirStmt {
        return super.useAt(index) as MirStmt;
    }
}

export interface MirFmt {
    format(unit: Unit<MirStmt>): string;
}

export class MirMeta extends MirStmt {
    withDefs_ = false;

    static UNDEFINED = new MirMeta("undefined");
    static NULL = new MirMeta("null");
    static GLOBAL = new MirMeta("globalThis");
    static LEXENV = new MirMeta("LexEnv");
    static HOLE = new MirMeta("hole");
    static FALSE = new MirMeta("false");
    static TRUE = new MirMeta("true");

    private name: string;
    private constructor(name: string) {
        super([]);
        this.name = name;
    }

    format(fmt: MirFmt): string {
        return this.name;
    }
}

// special inst used by runtime
export class MirInstinct extends MirStmt {
    private name: ArkInstinct;
    constructor(name: ArkInstinct, args: MirStmt[]) {
        super(args);
        this.name = name;
    }
    format(fmt: MirFmt): string {
        throw new Error("Method not implemented.");
    }
}

export class MirStr extends MirStmt {
    private value: string;
    constructor(value: string) {
        super([]);
        this.value = value;
    }
    format(fmt: MirFmt): string {
        return `"${this.value}"`;
    }
}

export class MirNum extends MirStmt {
    private value: number;
    constructor(value: number) {
        super([]);
        this.value = value;
    }
    format(fmt: MirFmt): string {
        return `${this.value}`;
    }
}

export class MirReg extends MirStmt {
    private index: number;
    constructor(index: number) {
        super([]);
        this.index = index;
    }
    format(fmt: MirFmt): string {
        return `$r${this.index}`;
    }
}

export class MirArg extends MirStmt {
    private index: number;
    constructor(index: number) {
        super([]);
        this.index = index;
    }
    format(fmt: MirFmt): string {
        return `$a${this.index}`;
    }
}

export class MirLexVar extends MirStmt {
    private name: string;
    constructor(name: string) {
        super([]);
        this.name = name;
    }
    format(fmt: MirFmt): string {
        return `$e$${this.name}`;
    }
}

export class MirVar extends MirStmt {
    private value: string;
    constructor(value: string) {
        super([]);
        this.value = value;
    }
    format(fmt: MirFmt): string {
        return `$v$${this.value}`;
    }
}

export class MirLabel extends MirStmt {
    private value: string;
    constructor(value: string) {
        super([]);
        this.value = value;
    }

    get label(): string {
        return this.value;
    }
    format(fmt: MirFmt): string {
        return `$l$${this.value}`;
    }
}

export class MirCopy extends MirStmt {
    constructor(to: MirStmt, from: MirStmt) {
        super([to, from]);
    }
    format(fmt: MirFmt): string {
        return `copy ${fmt.format(this.useAt(0))}, ${fmt.format(this.useAt(1))}`;
    }
}

export class MirBin extends MirStmt {
    private op: ArkBin;
    constructor(op: ArkBin, left: MirStmt, right: MirStmt) {
        super([left, right]);
        this.op = op;
    }
    format(fmt: MirFmt): string {
        return `bin(${this.op}) ${fmt.format(this.useAt(0))}, ${fmt.format(this.useAt(1))}`;
    }
}

export class MirRet extends MirStmt {
    constructor(value: MirStmt) {
        super([value], true);
    }
    format(fmt: MirFmt): string {
        return `return ${fmt.format(this.useAt(0))}`;
    }
}

export class MirGoto extends MirStmt {
    constructor(target: MirLabel) {
        super([target], true);
    }

    get target(): MirLabel {
        return this.useAt(0) as MirLabel;
    }
    format(fmt: MirFmt): string {
        return `goto ${fmt.format(this.useAt(0))}`;
    }
}

export class MirCond extends MirStmt {
    constructor(cond: MirStmt, trueLabel: MirLabel, falseLabel: MirLabel) {
        super([cond, trueLabel, falseLabel], true);
    }

    get cond(): MirStmt {
        return this.useAt(0) as MirStmt
    }
    get trueLabel(): MirLabel {
        return this.useAt(1) as MirLabel;
    }
    get falseLabel(): MirLabel {
        return this.useAt(2) as MirLabel;
    }
    format(fmt: MirFmt): string {
        return `cond ${fmt.format(this.useAt(0))} ${fmt.format(this.useAt(1))} ${fmt.format(this.useAt(2))}`;
    }
}

export class MirCall extends MirStmt {
    constructor(target: MirStmt, args: MirStmt[]) {
        super([target, ...args]);
    }
    format(fmt: MirFmt): string {
        let args = "";
        for (let use of this.uses()) {
            args += `${fmt.format(use.use)}, `;
        }
        return `call ${args}`;
    }
}

export class MirCallThis extends MirCall {
    constructor(target: MirStmt, this_: MirStmt, args: MirStmt[]) {
        super(target, [this_, ...args]);
    }
}

export class MirGet extends MirStmt {
    constructor(obj: MirStmt, key: MirStmt) {
        super([obj, key]);
    }
    format(fmt: MirFmt): string {
        return `get ${fmt.format(this.useAt(0))} ${fmt.format(this.useAt(1))}}`;
    }
}

export class MirSet extends MirStmt {
    constructor(target: MirStmt, key: MirStmt, obj: MirStmt) {
        super([target, key, obj]);
    }
    format(fmt: MirFmt): string {
        return `set ${fmt.format(this.useAt(0))}.${fmt.format(this.useAt(1))} = ${fmt.format(this.useAt(2))}`;
    }
}

export class MirFunc extends MirStmt {
    private arkFunc_: ArkFunc;
    constructor(arkFunc: ArkFunc) {
        super([]);
        this.arkFunc_ = arkFunc;
    }
    get arkFunc(): ArkFunc {
        return this.arkFunc_;
    }
    format(fmt: MirFmt): string {
        return `func$${this.arkFunc.name}`;
    }
}

export class MirAccessor extends MirStmt {
    constructor(obj: MirStmt, key: MirStmt, getter: MirStmt, setter: MirStmt) {
        super([obj, key, getter, setter]);
    }

    format(fmt: MirFmt): string {
        return `accessor ${fmt.format(this.useAt(0))} ${fmt.format(this.useAt(1))} ${fmt.format(this.useAt(2))} ${fmt.format(this.useAt(3))}`;
    }
}

export class MirClass extends MirStmt {
    private arkClass_: ArkClass;
    private parentClass_: ArkClass;

    constructor(arkClass: ArkClass, parent: ArkClass) {
        super([]);
        this.arkClass_ = arkClass;
        this.parentClass_ = parent;
    }

    get arkClass(): ArkClass {
        return this.arkClass_;
    }

    get parentClass(): ArkClass {
        return this.parentClass_;
    }

    format(fmt: MirFmt): string {
        return `class$${this.arkClass.ctFunc.name
            }$${this.arkClass.props.map((v) => v.func.name).join("$")}`;
    }
}

export class MirPhi extends MirStmt {
    constructor(elements: MirStmt[]) {
        super(elements);
    }

    format(fmt: MirFmt): string {
        let str = "phi ";
        for (let use of this.uses()) {
            str += `${fmt.format(use.use)}, `;
        }
        return str;
    }
}