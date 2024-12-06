import { expect, test } from "vitest";
import { AbcLit, AbcLitType } from "../src/model/abc/AbcInst";
import { Asserts } from "../src/utils/Asserts";

function getLitArray(litStr: string): AbcLit[] {
    // "{ 4 [ string:\"greet\", method:greet, method_affiliate:0, i32:1, ] }"

    // 提取数组长度
    const arrayLengthMatch = litStr.match(/^{\s*(\d+)/);
    const arrayLength = arrayLengthMatch ? parseInt(arrayLengthMatch[1], 10) : null;
    console.log(arrayLength);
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


test("getLitArray1", () => {
    const litStr = "{ 4 [ string:\"greet\", method:greet, method_affiliate:0, i32:1, ]}";
    const result = getLitArray(litStr);
    expect(result).toMatchObject([
        new AbcLit(AbcLitType.STRING, "greet"),
        new AbcLit(AbcLitType.METHOD, "greet"),
        new AbcLit(AbcLitType.METHOD_AFFILIATE, 0),
        new AbcLit(AbcLitType.I32, 1),
    ]);
})

test("getLitArray2", () => {
    const litStr = "{ 7 [ string:\"onCreate\", method:onCreate, method_affiliate:2, string:\"onWindowStageCreate\", method:onWindowStageCreate, method_affiliate:1, i32:2, ]}";
    const result = getLitArray(litStr);
    expect(result).toMatchObject([
        new AbcLit(AbcLitType.STRING, "onCreate"),
        new AbcLit(AbcLitType.METHOD, "onCreate"),
        new AbcLit(AbcLitType.METHOD_AFFILIATE, 2),
        new AbcLit(AbcLitType.STRING, "onWindowStageCreate"),
        new AbcLit(AbcLitType.METHOD, "onWindowStageCreate"),
        new AbcLit(AbcLitType.METHOD_AFFILIATE, 1),
        new AbcLit(AbcLitType.I32, 2),
    ]);
})