import { Asserts } from "../../utils/Asserts";
import { AbcFlags } from "./AbcFlags";
import { AbcOp } from "./AbcOp";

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

    getMethod(index: number): string {
        return this.ids[index];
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
                    case "u1":
                    case "u8":
                    case "u16":
                    case "u32":
                    case "u64":
                        result.push(new AbcLit(AbcLitType.UINT, value));
                        break;
                    case "i8":
                    case "i16":
                    case "i32":
                    case "i64":
                        result.push(new AbcLit(AbcLitType.INT, value));
                        break;
                    case "null_value":
                        result.push(new AbcLit(AbcLitType.NULL_VALUE, value));
                        break;
                    case "method_affiliate":
                        result.push(new AbcLit(AbcLitType.METHOD_AFFILIATE, value));
                        break;
                    case "lit_index":
                        result.push(new AbcLit(AbcLitType.LIT_INDEX, value));
                        break;
                    case "lit_offset":
                        result.push(new AbcLit(AbcLitType.LIT_OFFSET, value));
                        break;
                    default:
                        break;
                }
            } else if (match[3] !== undefined) {
                // 匹配 f32 或 f64
                const value = parseFloat(match[4]);  // 将浮点数字符串转为浮点数
                switch (match[3]) {
                    case "f32":
                    case "f64":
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
                    case "method":
                        result.push(new AbcLit(AbcLitType.METHOD, match[7]));
                        break;
                    case "getter":
                        result.push(new AbcLit(AbcLitType.GETTER, match[7]));
                        break;
                    case "setter":
                        result.push(new AbcLit(AbcLitType.SETTER, match[7]));
                        break;
                    case "generator_method":
                        result.push(new AbcLit(AbcLitType.GENERATOR_METHOD, match[7]));
                        break;
                    case "accessor":
                        result.push(new AbcLit(AbcLitType.ACCESSOR, match[7]));
                        break;
                    case "tagvalue":
                        result.push(new AbcLit(AbcLitType.TAGVALUE, match[7]));
                        break;
                    case "async_generator_method":
                        result.push(new AbcLit(AbcLitType.ASYNC_GENERATOR_METHOD, match[7]));
                        break;
                    case "builtin_type":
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