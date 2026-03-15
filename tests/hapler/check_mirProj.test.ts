import path from "path";
import fs from 'fs';
import { expect, test } from 'vitest'
import { AbcBuilder } from "../../src/hapler/builder/abc/AbcBuilder";
import { MirBuilder } from "../../src/hapler/builder/mir/MirBuilder";
import { AbcProj } from "../../src/hapler/model/abc/AbcProj";
import { MirProj } from "../../src/hapler/model/mir/MirProj";
import Logger, { LOG_LEVEL } from '../../src/hapler/utils/logger';
import { ArkBuilder } from "../../src/hapler/builder/arkir/ArkBuilder";
import { Scene } from "../../src/Scene";

// json目录
const jsonDir = "./tests/hapler/input/evaluation_apps/";

// 读取目录下的所有json
const getJsonFiles = (dir: string) => {
    try {
        // 读取目录中的文件
        const files = fs.readdirSync(dir);

        // 筛选出所有的 .json 文件
        const jsonFiles = files.filter(file => file.endsWith('.json')).map(file => path.join(dir, file));

        return jsonFiles;
    } catch (error) {
        console.error(`Error reading directory: ${dir}`, error);
        return [];
    }
};

console.log(getJsonFiles(jsonDir));

const logPath = 'targets/log/Abc2MirTest.log';
Logger.configure(logPath, LOG_LEVEL.ERROR, LOG_LEVEL.ERROR);

test.each(getJsonFiles(jsonDir))("Hapler: %s", (jsonFile) => {
    let abcBuilder: AbcBuilder = new AbcBuilder();

    let abcProj: AbcProj = abcBuilder.build(jsonFile);

    let mirBuilder: MirBuilder = new MirBuilder(abcProj);

    let mirProj: MirProj = mirBuilder.build();

    let arkBuilder: ArkBuilder = new ArkBuilder();

    let scene: Scene = arkBuilder.fromProject(mirProj);
    scene.inferTypes();
});
