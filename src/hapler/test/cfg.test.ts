import { expect, test } from 'vitest'
import { AbcBuilder } from '../src/builder/abc/AbcBuilder';
function sum(a: number, b: number) {
    return a + b;
}

test('build cfg', () => {
    new AbcBuilder().build("./test/demo.json");
    expect(sum(1, 2)).toBe(3)
})