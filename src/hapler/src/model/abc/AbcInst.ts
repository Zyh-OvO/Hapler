import { Asserts } from "../../utils/Asserts";
import { AbcFlags } from "./AbcFlags";
import { AbcFunc } from "./AbcFunc";
import { AbcOp } from "./AbcOp";

export enum AbcLitType {
    STRING,
    I32,
    METHOD,
    METHOD_AFFILIATE,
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
    toString_: string;

    constructor(op: AbcOp, imms: number[], regs: number[], ids: string[], flag: number, toString_: string) {
        this.op = op
        this.imms = imms;
        this.regs = regs;
        this.ids = ids;
        this.flag = flag;
        this.toString_ = toString_;
    }

    getStr(index: number): string {
        return this.ids[index].replace(/^"|"$/g, "");
    }

    getMethod(index: number): string {
        return this.ids[index];
    }

    getLitArray(index: number): AbcLit[] {
        // "{ 4 [ string:\"greet\", method:greet, method_affiliate:0, i32:1, ] }"
        const litStr = this.ids[index];

        // 提取数组长度
        const arrayLengthMatch = litStr.match(/^\{\s*(\d+)/);
        const arrayLength = arrayLengthMatch ? parseInt(arrayLengthMatch[1], 10) : null;
        Asserts.assert(arrayLength != null, "arrayLength is null");

        // 正则解析每种类型的字段
        const regex = /\bstring:"(.+?)"|\bi32:(\d+)|\bmethod:([^\s,]+)|\bmethod_affiliate:(\d+)/g;
        const result: AbcLit[] = [];

        let match;
        while ((match = regex.exec(litStr)) !== null) {
            if (match[1]) {
                // 匹配 string:"..."
                result.push(new AbcLit(AbcLitType.STRING, match[1]));
            } else if (match[2]) {
                // 匹配 i32:...
                result.push(new AbcLit(AbcLitType.I32, parseInt(match[2], 10)));
            } else if (match[3]) {
                // 匹配 method:...
                result.push(new AbcLit(AbcLitType.METHOD, match[3]));
            } else if (match[4]) {
                // 匹配 method_affiliate:...
                result.push(new AbcLit(AbcLitType.METHOD_AFFILIATE, parseInt(match[4], 10)));
            }
        }

        // 校验结果数组长度是否与 arrayLength 一致
        Asserts.assert(result.length === arrayLength, "arrayLength does not match result.length");
        return result;
    }

    hasFlag(flagToCheck: AbcFlags): boolean {
        return (this.flag & flagToCheck) !== 0;
    }

    toString(): string {
        return this.toString_;
    }
}