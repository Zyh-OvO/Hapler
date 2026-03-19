import Logger, { LOG_LEVEL } from '../../src/utils/logger';
import { SceneConfig } from '../../src';
import { Sdk } from '../../src/Config';
import path from 'path';
import { AbcBuilder } from '../../src/hapler/builder/abc/AbcBuilder';
import { MirBuilder } from '../../src/hapler/builder/mir/MirBuilder';
import { ArkBuilder } from '../../src/hapler/builder/arkir/ArkBuilder';


const projectName = '';
const sdks: Sdk[] = [
    {
        moduleName:'',
        name: 'ohos',
        path: '/Users/macx/SDK/Huawei/DevEco/command-line-tools/sdk/default/openharmony/ets',
    },
    {
        moduleName:'',
        name: 'hms',
        path: '/Users/macx/SDK/Huawei/DevEco/command-line-tools/sdk/default/hms/ets',
    },
    // {
    //     moduleName:'',
    //     name: 'ohos',
    //     path: '/Users/macx/Downloads/command-line-tools/sdk/default/openharmony/ets',
    // }
]

async function run(codeDir:string) {
    console.log(`Running Hapler Bench ${codeDir}`);
    const abcName = path.basename(codeDir);
    const codesPath = `${codeDir}/codes`;
    const recordsPath = `${codeDir}/${abcName}_compact_records.json`;
    const opcodePath = `${codeDir}/${abcName}_compact_opcode.json`;
    const literalPath = `${codeDir}/${abcName}_compact_literal.json`;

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
        }
    }
}

const argv = process.argv;
if(argv.length < 4){
    console.log(`invalid argv`);
    process.exit(1);
}

(async function main() {
    const [codeDir,logFile] = argv.slice(2);
    Logger.configure(logFile,LOG_LEVEL.ERROR,LOG_LEVEL.INFO);
    console.log(`run codeDir ${codeDir}`);
    await run(codeDir);
})();