import { Asserts } from "../../utils/Asserts";
import { AbcFlags } from "./AbcFlags";
import { AbcOp } from "./AbcOp";

export enum LitPrefix {
    // Integer types (unsigned)
    U1 = "u1",
    U8 = "u8",
    U16 = "u16",
    U32 = "u32",
    U64 = "u64",
    // Integer types (signed)
    I8 = "i8",
    I16 = "i16",
    I32 = "i32",
    I64 = "i64",
    // Float types
    F32 = "f32",
    F64 = "f64",
    // Special types
    NULL_VALUE = "null_value",
    // Method/property related
    METHOD = "method",
    METHOD_AFFILIATE = "method_affiliate",
    GETTER = "getter",
    SETTER = "setter",
    GENERATOR_METHOD = "generator_method",
    ACCESSOR = "accessor",
    ASYNC_GENERATOR_METHOD = "async_generator_method",
    TAGVALUE = "tagvalue",
    BUILTIN_TYPE = "builtin_type",
    // Literal indexing
    LIT_INDEX = "lit_index",
    LIT_OFFSET = "lit_offset",
    // String prefix
    STRING = "string",
}

export enum AbcLitType {
    UINT,
    INT,
    FLOAT,
    STRING,
    METHOD,
    METHOD_AFFILIATE,
    GETTER,
    SETTER,
    GENERATOR_METHOD,
    ACCESSOR,
    NULL_VALUE,
    TAGVALUE,
    ASYNC_GENERATOR_METHOD,
    LIT_INDEX,
    LIT_OFFSET,
    BUILTIN_TYPE,
}

export class AbcLit {
    private litType_: AbcLitType;
    private value_: number | string;

    constructor(litType: AbcLitType, value: number | string) {
        this.litType_ = litType;
        this.value_ = value;
    }

    get litType(): AbcLitType {
        return this.litType_;
    }

    get value(): number | string {
        return this.value_;
    }
}

export class AbcInst {
    op: AbcOp;
    imms: number[];
    regs: number[];
    ids: string[];
    flag: number;
    instStr: string;

    constructor(op: AbcOp, imms: number[], regs: number[], ids: string[], flag: number, instStr: string) {
        this.op = op
        this.imms = imms;
        this.regs = regs;
        this.ids = ids;
        this.flag = flag;
        this.instStr = instStr;
    }

    getStr(index: number): string {
        return this.ids[index].replace(/^"|"$/g, "");
    }

    getMethod(index: number): number {
        return parseInt(this.ids[index]);
    }

    getLitArray(index: number): AbcLit[] {
        // "{ 4 [ string:\"greet\", method:greet, method_affiliate:0, i32:1, ] }"
        // string: prop name
        // method: method name
        // method_affiliate: prop kind(getter, setter, method)
        // i32: number of prop
        const litStr = this.ids[index];

        // 提取数组长度
        const arrayLengthMatch = litStr.match(/^{\s*(\d+)/);
        const arrayLength = arrayLengthMatch ? parseInt(arrayLengthMatch[1], 10) : null;
        Asserts.assert(arrayLength !== null, "arrayLength is null");

        // 正则解析每种类型的字段
        // f32 and f64 could be with a float or integer
        const regex = /\b(u1|u8|i8|u16|i16|u32|i32|u64|i64|null_value|method_affiliate|lit_index|lit_offset):([+-]?\d+)|\b(f32|f64):([+-]?\d+(?:\.\d+)?)|\bstring:"([^"]*)"|\b(method|getter|setter|generator_method|accessor|tagvalue|async_generator_method|builtin_type):([^\s,]+)/g;
        const result: AbcLit[] = [];

        let match;
        while ((match = regex.exec(litStr)) !== null) {
            if (match[1] !== undefined) {
                // 匹配 u1, u8, i8, i16, i32, i64, u64, method_affiliate, lit_index, lit_offset 等
                const value = parseInt(match[2], 10);  // 将数字部分转为整数
                switch (match[1]) {
                    case LitPrefix.U1:
                    case LitPrefix.U8:
                    case LitPrefix.U16:
                    case LitPrefix.U32:
                    case LitPrefix.U64:
                        result.push(new AbcLit(AbcLitType.UINT, value));
                        break;
                    case LitPrefix.I8:
                    case LitPrefix.I16:
                    case LitPrefix.I32:
                    case LitPrefix.I64:
                        result.push(new AbcLit(AbcLitType.INT, value));
                        break;
                    case LitPrefix.NULL_VALUE:
                        result.push(new AbcLit(AbcLitType.NULL_VALUE, value));
                        break;
                    case LitPrefix.METHOD_AFFILIATE:
                        result.push(new AbcLit(AbcLitType.METHOD_AFFILIATE, value));
                        break;
                    case LitPrefix.LIT_INDEX:
                        result.push(new AbcLit(AbcLitType.LIT_INDEX, value));
                        break;
                    case LitPrefix.LIT_OFFSET:
                        result.push(new AbcLit(AbcLitType.LIT_OFFSET, value));
                        break;
                    default:
                        break;
                }
            } else if (match[3] !== undefined) {
                // 匹配 f32 或 f64
                const value = parseFloat(match[4]);  // 将浮点数字符串转为浮点数
                switch (match[3]) {
                    case LitPrefix.F32:
                    case LitPrefix.F64:
                        result.push(new AbcLit(AbcLitType.FLOAT, value));
                        break;
                    default:
                        break;
                }
            } else if (match[5] !== undefined) {
                // 匹配 string:"..."
                result.push(new AbcLit(AbcLitType.STRING, match[5]));
            } else if (match[6] !== undefined) {
                // 匹配 method, getter, setter 等
                switch (match[6]) {
                    case LitPrefix.METHOD:
                        result.push(new AbcLit(AbcLitType.METHOD, parseInt(match[7])));
                        break;
                    case LitPrefix.GETTER:
                        result.push(new AbcLit(AbcLitType.GETTER, parseInt(match[7])));
                        break;
                    case LitPrefix.SETTER:
                        result.push(new AbcLit(AbcLitType.SETTER, parseInt(match[7])));
                        break;
                    case LitPrefix.GENERATOR_METHOD:
                        result.push(new AbcLit(AbcLitType.GENERATOR_METHOD, parseInt(match[7])));
                        break;
                    case LitPrefix.ASYNC_GENERATOR_METHOD:
                        result.push(new AbcLit(AbcLitType.ASYNC_GENERATOR_METHOD, parseInt(match[7])));
                        break;
                    case LitPrefix.ACCESSOR:
                        result.push(new AbcLit(AbcLitType.ACCESSOR, match[7]));
                        break;
                    case LitPrefix.TAGVALUE:
                        result.push(new AbcLit(AbcLitType.TAGVALUE, match[7]));
                        break;
                    case LitPrefix.BUILTIN_TYPE:
                        result.push(new AbcLit(AbcLitType.BUILTIN_TYPE, match[7]));
                        break;
                    default:
                        break;
                }
            }
        }

        // 校验结果数组长度是否与 arrayLength 一致
        Asserts.assert(result.length === arrayLength, `${this.instStr}: arrayLength(${arrayLength}) does not match result.length(${result.length})`);
        return result;
    }

    hasFlag(flagToCheck: AbcFlags): boolean {
        return (this.flag & flagToCheck) !== 0;
    }

    toString(): string {
        return `${AbcOp[this.op]} ${this.regs.join(',')} ${this.imms.join(',')} ${this.ids.join(',')} `;
    }
}