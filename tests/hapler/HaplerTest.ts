import fs from 'fs';
import path from 'path';
import Logger, { LOG_LEVEL } from '../../src/utils/logger';
import { Sdk, SceneConfig } from '../../src/Config';
import { Scene } from '../../src/Scene';
import { AbcBuilder } from '../../src/hapler/builder/abc/AbcBuilder';
import { MirBuilder } from '../../src/hapler/builder/mir/MirBuilder';
import { ArkBuilder } from '../../src/hapler/builder/arkir/ArkBuilder';
import { ScenePrinter } from '../../src/save/PrinterBuilder';
import { AbcDotBuilder } from '../../src/hapler/builder/abc/AbcDotBuilder';
import { MirDotBuilder } from '../../src/hapler/utils/MirDotBuilder';


const ohosSdk: Sdk = {
    name: "ohosSdk",
    path: `/Users/zengyuhui/code/HaplerEvaluation/dataFlow/hapFlowArtifact/sdk/default/openharmony/ets`,
    moduleName: ""
}

const hmsSdk: Sdk = {
    name: "hmsSdk",
    path: `/Users/zengyuhui/code/HaplerEvaluation/dataFlow/hapFlowArtifact/sdk/default/hms/ets`,
    moduleName: ""
}

function getScene(codeDir: string) {
    const abcName = path.basename(codeDir);
    const codesPath = `${codeDir}/codes`;
    const recordsPath = `${codeDir}/${abcName}_compact_records.json`;
    const opcodePath = `${codeDir}/${abcName}_compact_opcode.json`;
    const literalPath = `${codeDir}/${abcName}_compact_literal.json`;

    const sceneConfig = new SceneConfig();
    sceneConfig.buildConfig('', '', [], []);

    const outPath = `out/${abcName}`;

    const abcBuilder = new AbcBuilder();
    const abcProj = abcBuilder.build(opcodePath, codesPath, recordsPath, literalPath);

    const abcDotBuilder = new AbcDotBuilder();
    abcDotBuilder.build(abcProj, `${outPath}/abc`);

    const mirBuilder = new MirBuilder(abcProj);
    const mirProj = mirBuilder.build();

    const mirDotBuilder = new MirDotBuilder();
    mirDotBuilder.build(mirProj, `${outPath}/mir`);

    const arkBuilder = new ArkBuilder(sceneConfig);
    const scene = arkBuilder.fromProject(mirProj);
    scene.inferTypes();

    const scenePrinter = new ScenePrinter(scene, `${outPath}/ark`, { noMethodBody: false, pureTs: true });
    scenePrinter.dumpToIR();
    scenePrinter.dumpToDot();

    return scene;
}

function main() {
    Logger.configure('HaplerEvaluation.log', LOG_LEVEL.ERROR, LOG_LEVEL.ERROR);
    const scene = getScene('/home/fetchHaps/harmonyos_codelabs_src/AdsKit-Codelab-Splash-ArkTS/all_abc/AdsKit-Codelab-Splash-ArkTS-default-unsigned_entry-default_modules');
}

main();