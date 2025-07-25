import { expect, test } from 'vitest'
import { AbcBuilder } from '../src/builder/abc/AbcBuilder';
import { DotBuilder } from '../src/builder/abc/AbcDotBuilder';
import { describe } from 'node:test';
import { AbcProj } from '../src/model/abc/AbcProj';

describe("cfg test", () => {
    let demoNames = ["demo", "demo_trap", "demo_if_for", "demo_branch_loop", "demo_class_complex", "demo_class"];

    for (let path of demoNames) {
        test(`cfg ${path}`, () => {
            let builder = new AbcBuilder();
            let proj = builder.build(`./test/${path}.json`);
            let dotBuilder = new DotBuilder();
            dotBuilder.build(proj, `./targets/preview/${path}/`);
        });
    }
});


