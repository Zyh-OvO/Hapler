import { Asserts } from "../../utils/Asserts";
import { AbcFlags } from "./AbcFlags";
import { AbcOp } from "./AbcOp";

export class AbcLit {
    name: string;
    method: string;
    method_affiliate: number;

    constructor(str: string, method: string, method_affiliate: number) {
        this.name = str;
        this.method = method;
        this.method_affiliate = method_affiliate;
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
        // "{ 4 [ string:\"greet\", method:greet, method_affiliate:0, i32:1, ]}"
        let litStr = this.ids[index];

        const arrayLengthMatch = litStr.match(/^\{\s*(\d+)/);
        const objectCountMatch = litStr.match(/i32:(\d+)/);

        const arrayLength = arrayLengthMatch ? parseInt(arrayLengthMatch[1], 10) : null;
        const objectCount = objectCountMatch ? parseInt(objectCountMatch[1], 10) : null;
        Asserts.assert(arrayLength != null, "arrayLength is null");
        Asserts.assert(objectCount != null, "objectCount is null");

        const regex = /string:"([^"]+)",\s*method:([^,]+),\s*method_affiliate:(\d+)/g;
        const result = [];

        let match;
        while ((match = regex.exec(litStr)) !== null) {
            const [_, stringField, methodField, methodAffiliate] = match;
            result.push(new AbcLit(stringField, methodField, parseInt(methodAffiliate, 10)));
        }
        return result;
    }

    hasFlag(flagToCheck: AbcFlags): boolean {
        return (this.flag & flagToCheck) !== 0;
    }

    toString(): string {
        return this.toString_;
    }
}