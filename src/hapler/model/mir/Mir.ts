import { Link } from '../../core/Link';
import { Unit } from '../../core/Unit';
import { contextSymbol2String, MirBinOp, MirContextSymbol, MirInstinctOp, MirUniOp } from './MirOp';
import { MirBlock } from './MirBlock';
import { MirClass } from './MirClass';
import { MirFunc } from './MirFunc';
import { DebugAsserts } from '../../utils/DebugAsserts';
import Logger, { LOG_MODULE_TYPE } from '../../../utils/logger';

const logger = Logger.getLogger(LOG_MODULE_TYPE.HAPLER, 'MIR');

const nodeId = function() {
    let count = 1;
    return function() {
        return count++;
    };
}();

export abstract class MirStmt extends Unit<MirStmt> implements Link<MirStmt> {
    id_: number;
    prev: Link<MirStmt>;
    next: Link<MirStmt>;
    private block_?: MirBlock;

    constructor(uses: MirStmt[]) {
        super(uses);
        this.id_ = nodeId();
        this.prev = this;
        this.next = this;
    }

    abstract format(fmt: MirFmt): string;

    useAt(index: number): MirStmt {
        return super.useAt(index) as MirStmt;
    }

    uses(): Iterable<MirStmt> {
        return super.uses() as Iterable<MirStmt>;
    }

    useList(): MirStmt[] {
        return Array.from(super.uses()).map(v => v! as MirStmt);
    }

    userList(): MirStmt[] {
        return Array.from(super.users()).map(v => v!.user as MirStmt);
    }

    id(): number {
        return this.id_;
    }

    delete(rec: boolean = false): void {
        const uses = this.uses();
        if (this.block_) {
            this.block_.remove(this);
        } else {
            this.remove();
        }
        if (rec) {
            for (const use of uses) {
                if (use.hasNoUser()) {
                    use.delete(rec);
                }
            }
        }
    }

    get block(): MirBlock | undefined {
        return this.block_;
    }

    set block(block: MirBlock | undefined) {
        this.block_ = block;
        logger.debug(`set block ${block ? block.label : 'undefined'} for stmt ${this.id_}`);
    }
}

export abstract class MirValue extends MirStmt {
    toStr(): string {
        return '';
    }
}

export abstract class MirBranch extends MirStmt {
    targets(): MirBlock[] {
        return [];
    }
}

export interface MirFmt {
    format(unit: Unit<MirStmt>): string;
}

// -------------------------------------
// mirvalue begin

export class MirMeta extends MirValue {
    withDefs_ = false;

    static UNDEFINED = new MirMeta('undefined');
    static NULL = new MirMeta('null');
    static GLOBAL = new MirMeta('globalThis');
    static LEXENV = new MirMeta('LexEnv');
    static HOLE = new MirMeta('hole');
    static FALSE = new MirMeta('false');
    static TRUE = new MirMeta('true');
    static NAN = new MirMeta('NaN');
    static INFINITY = new MirMeta('Infinity');
    static SYMBOL = new MirMeta('Symbol');

    private name_: string;

    private constructor(name: string) {
        super([]);
        this.name_ = name;
    }

    format(fmt: MirFmt): string {
        return this.name_;
    }

    get name() {
        return this.name_;
    }
}

export class MirContext extends MirValue {
    private symbol_: MirContextSymbol;

    constructor(symbol: MirContextSymbol) {
        super([]);
        this.symbol_ = symbol;
    }

    format(fmt: MirFmt): string {
        return `${this.name}`;
    }

    get symbol(): MirContextSymbol {
        return this.symbol_;
    }

    get name(): string {
        return contextSymbol2String(this.symbol_);
    }
}

export class MirRegex extends MirValue {
    private regex_: string;
    private modifier_: number;

    constructor(regex: string, modifier: number) {
        super([]);
        this.regex_ = regex;
        this.modifier_ = modifier;
    }

    get regex(): string {
        return this.regex_;
    }

    get modifier(): number {
        return this.modifier_;
    }

    getRegExpString(): string {
        const modifierMap: { [key: number]: string } = {
            1: 'g',
            2: 'i',
            4: 'm',
            8: 's',
            16: 'u',
            32: 'y',
        };

        let modifierString = '';

        // 遍历修饰符，检查每一位是否启用
        for (const [value, modifierChar] of Object.entries(modifierMap)) {
            if (this.modifier_ & Number(value)) {
                modifierString += modifierChar;
            }
        }

        return `/${this.regex_}/${modifierString}`; // 返回字符串格式的正则表达式
    }

    format(fmt: MirFmt): string {
        return `regex ${this.regex_} ${this.modifier_}`;
    }
}

export class MirStr extends MirValue {
    private value_: string;

    constructor(value: string) {
        super([]);
        this.value_ = value;
    }

    format(fmt: MirFmt): string {
        return `"${this.value_}"`;
    }

    get value(): string {
        return this.value_;
    }
}

export class MirNum extends MirValue {
    private value_: number;

    constructor(value: number) {
        super([]);
        this.value_ = value;
    }

    format(fmt: MirFmt): string {
        return `${this.value}`;
    }

    get value(): number {
        return this.value_;
    }
}

export class MirBigInt extends MirValue {
    private value_: bigint;

    constructor(value: bigint) {
        super([]);
        this.value_ = value;
    }

    format(fmt: MirFmt): string {
        return `${this.value_}n`;
    }

    get value(): bigint {
        return this.value_;
    }
}

export class MirReg extends MirValue {
    private index: number;

    constructor(index: number) {
        super([]);
        this.index = index;
    }

    format(fmt: MirFmt): string {
        return `$r${this.index}`;
    }

    value(): string {
        return `$r${this.index}`;
    }
}

export class MirVar extends MirValue {
    private name_: string;

    constructor(name: string) {
        super([]);
        this.name_ = name;
    }

    format(fmt: MirFmt): string {
        return `$v$${this.name_}`;
    }

    get name(): string {
        return this.name_;
    }
}

export class MirLexVar extends MirVar {
    private defFunc_: MirFunc;

    constructor(name: string, func: MirFunc) {
        super(name);
        this.defFunc_ = func;
    }

    format(fmt: MirFmt): string {
        return `$e$${this.name}`;
    }

    get defFunc(): MirFunc {
        return this.defFunc_;
    }
}

export class MirImportVar extends MirVar {
    private request_: string;

    constructor(name: string, request: string) {
        super(name);
        this.request_ = request;
    }

    format(fmt: MirFmt): string {
        return `$i$${this.name}`;
    }

    get request(): string {
        return this.request_;
    }
}

export class MirGlobal extends MirVar {
    private file_: string;

    constructor(name: string) {
        super(name);
        this.file_ = '';
    }

    format(fmt: MirFmt): string {
        return `$g$${this.name}`;
    }

    get file(): string {
        return this.file_;
    }
}

export class MirLabel extends MirValue {
    private value_: string;

    constructor(value: string) {
        super([]);
        this.value_ = value;
    }

    format(fmt: MirFmt): string {
        return `$l$${this.value_}`;
    }

    get value(): string {
        return this.value_;
    }
}

export class MirError extends MirValue {
    private name_: string;

    static NOT_EXIST = new MirError('notExist');
    static PATTERN_NON_COERCIBLE = new MirError('patternNonCoercible');
    static DELETE_SUPER_PROPERTY = new MirError('deleteSuperProperty');
    static CONST_ASSIGNMENT = new MirError('constAssignment');

    constructor(name: string) {
        super([]);
        this.name_ = name;
    }

    format(fmt: MirFmt): string {
        return `error ${this.name_}`;
    }

    get name(): string {
        return this.name_;
    }
}

// -------------------------------------
// stmt begin

// special inst used by runtime
export class MirInstinct extends MirStmt {
    private name_: MirInstinctOp;

    constructor(name: MirInstinctOp, args: MirStmt[]) {
        super(args);
        this.name_ = name;
    }

    format(fmt: MirFmt): string {
        let args = '';
        for (let use of this.uses()) {
            args += `${fmt.format(use)}, `;
        }
        return `instinct(${MirInstinctOp[this.name_]}) ${args}`;
    }

    get name(): MirInstinctOp {
        return this.name_;
    }

    args(): MirStmt[] {
        return Array.from(this.uses());
    }
}

export class MirCatch extends MirStmt {
    private name_: string;

    constructor(name_: string) {
        super([]);
        this.name_ = name_;
    }

    format(fmt: MirFmt): string {
        return `catch ${this.name_}`;
    }

    name(): string {
        return this.name_;
    }
}

export class MirCopy extends MirStmt {
    constructor(to: MirVar, from: MirStmt) {
        super([to, from]);
    }

    format(fmt: MirFmt): string {
        return `copy ${fmt.format(this.useAt(0))}, ${fmt.format(this.useAt(1))}`;
    }

    to() {
        return this.useAt(0) as MirVar;
    }

    from() {
        return this.useAt(1);
    }
}

export class MirUni extends MirStmt {
    private op_: MirUniOp;

    constructor(op: MirUniOp, rand: MirStmt) {
        super([rand]);
        this.op_ = op;
    }

    format(fmt: MirFmt): string {
        return `uni(${MirUniOp[this.op_]}) ${fmt.format(this.useAt(0))}`;
    }

    op(): MirUniOp {
        return this.op_;
    }

    rand() {
        return this.useAt(0);
    }
}

export class MirBin extends MirStmt {
    private op_: MirBinOp;

    constructor(op: MirBinOp, left: MirStmt, right: MirStmt) {
        super([left, right]);
        this.op_ = op;
    }

    format(fmt: MirFmt): string {
        return `bin(${MirBinOp[this.op_]}) ${fmt.format(this.useAt(0))}, ${fmt.format(this.useAt(1))}`;
    }

    op(): MirBinOp {
        return this.op_;
    }

    left() {
        return this.useAt(0);
    }

    right() {
        return this.useAt(1);
    }
}

export class MirRet extends MirBranch {
    constructor(value: MirStmt) {
        super([value]);
    }

    format(fmt: MirFmt): string {
        return `return ${fmt.format(this.useAt(0))}`;
    }

    public value(): MirStmt {
        return this.useAt(0);
    }
}

export class MirGoto extends MirBranch {
    constructor(target: MirLabel) {
        super([target]);
    }

    public target(): MirLabel {
        return this.useAt(0) as MirLabel;
    }

    format(fmt: MirFmt): string {
        return `goto ${fmt.format(this.useAt(0))}`;
    }
}

export class MirCond extends MirBranch {
    constructor(cond: MirStmt, trueLabel: MirLabel, falseLabel: MirLabel) {
        super([cond, trueLabel, falseLabel]);
    }

    public cond(): MirStmt {
        return this.useAt(0) as MirStmt;
    }

    public trueLabel(): MirLabel {
        return this.useAt(1) as MirLabel;
    }

    public falseLabel(): MirLabel {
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
        let args = '';
        for (let use of this.uses()) {
            args += `${fmt.format(use)}, `;
        }
        return `call ${args}`;
    }

    callee() {
        return this.useAt(0);
    }

    args() {
        return Array.from(this.uses()).slice(1);
    }
}

export class MirCallThis extends MirCall {
    constructor(target: MirStmt, this_: MirStmt, args: MirStmt[]) {
        super(target, [this_, ...args]);
    }

    this() {
        return this.useAt(1);
    }

    args() {
        return Array.from(this.uses()).slice(2);
    }
}

export class MirApply extends MirCall {
    constructor(target: MirStmt, this_: MirStmt, args: MirStmt) {
        super(target, [this_, args]);
    }

    this() {
        return this.useAt(1);
    }

    args() {
        return Array.from(this.uses()).slice(2);
    }
}

export class MirGet extends MirStmt {
    constructor(obj: MirStmt, key: MirStmt, accessorThis?: MirStmt) {
        super(accessorThis ? [obj, key, accessorThis] : [obj, key]);
    }

    format(fmt: MirFmt): string {
        return `get ${fmt.format(this.useAt(0))}.${fmt.format(this.useAt(1))}`;
    }

    obj(): MirStmt {
        return this.useAt(0);
    }

    key(): MirStmt {
        return this.useAt(1);
    }
}

// super.key
export class MirGetSuper extends MirGet {
    constructor(obj: MirStmt, key: MirStmt, accessorThis: MirStmt) {
        super(obj, key, accessorThis);
    }

    format(fmt: MirFmt): string {
        return `getSuper ${fmt.format(this.useAt(0))}.${fmt.format(this.useAt(1))}(${fmt.format(this.useAt(2))})`;
    }

    accessorThis(): MirStmt {
        return this.useAt(2);
    }
}

export class MirSet extends MirStmt {
    constructor(obj: MirStmt, key: MirStmt, value: MirStmt, accessorThis?: MirStmt) {
        super(accessorThis ? [obj, key, value, accessorThis] : [obj, key, value]);
    }

    format(fmt: MirFmt): string {
        return `set ${fmt.format(this.obj())}.${fmt.format(this.key())} = ${fmt.format(this.value())}`;
    }

    obj(): MirStmt {
        return this.useAt(0);
    }

    key(): MirStmt {
        return this.useAt(1);
    }

    value(): MirStmt {
        return this.useAt(2);
    }
}

export class MirSetSuper extends MirSet {
    constructor(obj: MirStmt, key: MirStmt, value: MirStmt, accessorThis: MirStmt) {
        super(obj, key, value, accessorThis);
    }

    format(fmt: MirFmt): string {
        return `setSuper ${fmt.format(this.obj())}.${fmt.format(this.key())} = ${fmt.format(this.value())}(${fmt.format(this.accessorThis())})`;
    }

    accessorThis(): MirStmt {
        return this.useAt(3);
    }
}

export class MirDefFunc extends MirStmt {
    private mirFunc_: MirFunc;
    private affiliate: number;

    constructor(mirFunc: MirFunc, affiliate: number, obj: MirStmt) {
        super([obj]);
        this.mirFunc_ = mirFunc;
        this.affiliate = affiliate;
    }

    get mirFunc(): MirFunc {
        return this.mirFunc_;
    }

    format(fmt: MirFmt): string {
        return `func$${this.mirFunc.name}`;
    }
}

export class MirAccessor extends MirStmt {
    constructor(obj: MirStmt, key: MirStmt, getter: MirStmt, setter: MirStmt) {
        super([obj, key, getter, setter]);
    }

    format(fmt: MirFmt): string {
        return `accessor ${fmt.format(this.useAt(0))}.${fmt.format(this.useAt(1))} = (getter)${fmt.format(this.useAt(2))} (setter)${fmt.format(this.useAt(3))}`;
    }

    get obj(): MirStmt {
        return this.useAt(0);
    }

    get key(): MirStmt {
        return this.useAt(1);
    }

    get getter(): MirStmt {
        return this.useAt(2);
    }

    get setter(): MirStmt {
        return this.useAt(3);
    }
}

export class MirDefClass extends MirStmt {
    private mirClass_: MirClass;

    constructor(arkClass: MirClass, parent: MirStmt) {
        super([parent]);
        this.mirClass_ = arkClass;
    }

    get mirClass(): MirClass {
        return this.mirClass_;
    }

    parentClass(): MirStmt {
        return this.useAt(0);
    }

    format(fmt: MirFmt): string {
        return `class$${this.mirClass.ctor.name}$`;
    }
}

export class MirPhi extends MirStmt {
    constructor(elements: [MirStmt, MirLabel][]) {
        super(elements.flat());
    }

    format(fmt: MirFmt): string {
        let str = 'phi ';
        for (let use of this.uses()) {
            str += `${fmt.format(use)}, `;
        }
        return str;
    }

    pairs(): [MirStmt, MirLabel][] {
        let pairs: [MirStmt, MirLabel][] = [];
        let useArr = Array.from(this.uses());
        DebugAsserts.assert(useArr.length % 2 === 0, 'phi use length must be even');
        for (let i = 0; i < useArr.length; i += 2) {
            let value = useArr[i];
            let label = useArr[i + 1] as MirLabel;
            pairs.push([value, label]);
        }
        return pairs;
    }
}

export class MirObject extends MirStmt {
    // k1, v1, k2, v2, ...
    constructor(properties: MirStmt[]) {
        super(properties);
    }

    format(fmt: MirFmt): string {
        let str = 'object{ ';
        let conuter = 0;
        for (let use of this.uses()) {
            if (conuter % 2 === 0) {
                str += `${fmt.format(use)}:`;
            } else {
                str += `${fmt.format(use)}, `;
            }
            conuter++;
        }
        return str + '}';
    }

    properties(): Map<string, MirStmt> {
        let props = new Map<string, MirStmt>();
        let conuter = 0;
        let key = '';
        for (let use of this.uses()) {
            if (conuter % 2 === 0) {
                key = (use as MirStr).value;
            } else {
                props.set(key, use);
            }
            conuter++;
        }
        return props;
    }

    keys(): string[] {
        return Array.from(this.properties().keys());
    }

    values(): MirStmt[] {
        return Array.from(this.properties().values());
    }
}

export class MirNew extends MirStmt {
    constructor(class_: MirStmt, args: MirStmt[]) {
        super([class_, ...args]);
    }

    format(fmt: MirFmt): string {
        let str = 'new ';
        let conuter = 0;
        for (let use of this.uses()) {
            if (conuter === 0) {
                str += `${fmt.format(use)}(`;
            } else {
                str += `${fmt.format(use)}, `;
            }
            conuter++;
        }
        return str + ')';
    }

    defClass(): MirStmt {
        return this.useAt(0);
    }

    args(): MirStmt[] {
        return Array.from(this.uses()).slice(1);
    }
}

export class MirArray extends MirStmt {
    constructor(items: MirStmt[]) {
        super(items);
    }

    format(fmt: MirFmt): string {
        let str = 'array[ ';
        for (let use of this.uses()) {
            str += `${fmt.format(use)}, `;
        }
        return str + ']';
    }

    items(): MirStmt[] {
        return Array.from(this.uses());
    }
}

export class MirThrow extends MirBranch {
    constructor(error: MirStmt) {
        super([error]);
    }

    format(fmt: MirFmt): string {
        return `throw ${fmt.format(this.useAt(0))}`;
    }

    error(): MirStmt {
        return this.useAt(0);
    }
}

export class MirAwait extends MirBranch {
    constructor(promise: MirStmt) {
        super([promise]);
    }

    format(fmt: MirFmt): string {
        return `await ${fmt.format(this.useAt(0))}`;
    }

    promise(): MirStmt {
        return this.useAt(0);
    }
}
