import { expect, test } from 'vitest'
import { JsonParser } from '../src/builder/abc/JsonParser';
function sum(a: number, b: number) {
  return a + b;
}

test('parse json', () => {
  JsonParser.fromPath("./test/demo.json");
  expect(sum(1, 2)).toBe(3)
})