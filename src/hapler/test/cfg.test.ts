import { expect, test } from 'vitest'
import { AbcBuilder } from '../src/builder/abc/AbcBuilder';
import { DotBuilder } from '../src/builder/abc/DotBuilder';
function sum(a: number, b: number) {
    return a + b;
}

// todo: 构建测试用例
test('build cfg', () => {
    let arkProj = new AbcBuilder().build("./test/demo_trap.json");
    new DotBuilder().build(arkProj, "./preview/abc.dot");
    expect(sum(1, 2)).toBe(3)
})