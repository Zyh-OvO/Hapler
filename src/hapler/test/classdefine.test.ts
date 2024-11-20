import { expect, test } from 'vitest'
import { MirCall, MirInstinct } from '../src/model/mir/Mir';
import { MirInstinctOp } from '../src/model/mir/MirOp';
import { AbcProj } from '../src/model/abc/AbcProj';
import { AbcBuilder } from '../src/builder/abc/AbcBuilder';
import { MirModuleBuilder } from '../src/builder/mir/MirBuilder';
import { Mir2Text } from '../src/pass/mir/funcs/Mir2Text';
import { Cfg2Dot } from '../src/pass/mir/funcs/Cfg2Dot';
import path from 'path';
import * as fs from 'fs';

import Logger, { LOG_LEVEL, LOG_MODULE_TYPE } from '../src/utils/logger';
const logPath = 'targets/log/Abc2ArkIR.log';
const logger = Logger.getLogger(LOG_MODULE_TYPE.ABC2ARKIR, 'Abc2ArkIRTest');
Logger.configure(logPath, LOG_LEVEL.DEBUG, LOG_LEVEL.DEBUG);

function writeDot(funcDot: string, saveDir: string) {
    let dot = `digraph G {\n`;
    funcDot = funcDot.split("\n").map((v) => `\t${v}`).join("\n");
    dot += funcDot;
    dot += '}\n';

    let filePath = path.join(saveDir, `entry.dot`);
    // 确保目录存在
    fs.mkdir(saveDir, { recursive: true }, (err) => {
        if (err) throw err;

        // 在目录创建完成后写入文件
        fs.writeFile(filePath, dot, (err) => {
            if (err) throw err;
        });
    });
}

test('test mir2text', () => {
    let abcBuilder: AbcBuilder = new AbcBuilder();
    let arkProj: AbcProj = abcBuilder.build("./test/demo_class_complex.json");

    let mirModuleBuilder: MirModuleBuilder = new MirModuleBuilder(arkProj);
    let arkModule = mirModuleBuilder.buildTest("com.example.myapplication.entry.ets.case.class_complex.func_main_0:(any,any,any)");
    console.log(arkModule);
    let entry = arkModule.mirModules[0].entry;
    let pass = new Mir2Text();
    let insts = pass.run(entry);
    for (let inst of insts) {
        console.log(inst);
    }

    let dotPass = new Cfg2Dot();
    let dotFile = dotPass.run(entry);
    writeDot(dotFile, "./targets/preview/demo_test/");
})