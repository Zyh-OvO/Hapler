import Logger, { LOG_LEVEL } from '../../src/utils/logger';
import { Scene, SceneConfig } from '../../src';
import { Sdk } from '../../src/Config';
import path from 'path';
import { AbcBuilder } from '../../src/hapler/builder/abc/AbcBuilder';
import { MirBuilder } from '../../src/hapler/builder/mir/MirBuilder';
import { ArkBuilder } from '../../src/hapler/builder/arkir/ArkBuilder';
import { assert, describe, it } from 'vitest';


const projectName = '';
const sdks: Sdk[] = [
    {
        moduleName:'',
        name: 'ohos',
        path: '/Users/macx/Downloads/command-line-tools/sdk/default/openharmony/ets',
    },
    {
        moduleName:'',
        name: 'ohos',
        path: '/Users/macx/Downloads/command-line-tools/sdk/default/hms/ets',
    },
    // {
    //     moduleName:'',
    //     name: 'ohos',
    //     path: '/Users/macx/Downloads/command-line-tools/sdk/default/openharmony/ets',
    // }
]

async function run() {
    let codeDir = "//Users/macx/Codes/projects/homeflow/tests/resources/HapMemLeak/1_1_simple_leak";
    console.log(`Running Hapler Bench ${codeDir}`);

    const abcName = "modules";
    const codesPath = `${codeDir}/${abcName}/codes`;
    const recordsPath = `${codeDir}/${abcName}/${abcName}_compact_records.json`;
    const opcodePath = `${codeDir}/${abcName}/${abcName}_compact_opcode.json`;
    const literalPath = `${codeDir}/${abcName}/${abcName}_compact_literal.json`;

    let config = new SceneConfig();
    config.buildFromProjectFiles(projectName,'',[],sdks);

    const abcBuilder = new AbcBuilder();
    const abcProj = abcBuilder.build(opcodePath,codesPath,recordsPath,literalPath);
    const size = 50;

    for (let i = 0; i < abcProj.modules.size; i+=size) {
        const mir = new MirBuilder(abcProj);
        const ark = new ArkBuilder(config);
        mir.iter((m)=>{
            ark.fromModule(m);
        },i,size);

        const scene = ark.scene;
        if(scene){
            scene.inferTypes();
            scene.inferTypes();
        }
    }
}

describe("Hapler File Debug", () => {
    it('test case', async () => {
        await run();
    })
})