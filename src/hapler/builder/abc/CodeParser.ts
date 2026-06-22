import * as fs from 'fs';
import path from 'path';
import { AbcProj } from '../../model/abc/AbcProj';
import { AbcFunc } from '../../model/abc/AbcFunc';
import { AbcInst } from '../../model/abc/AbcInst';
import { ArkOpHelper } from '../../model/abc/AbcOp';
import { AbcBlock } from '../../model/abc/AbcBlock';
import { AbcFlags } from '../../model/abc/AbcFlags';
import Logger, { LOG_MODULE_TYPE } from '../../../utils/logger';
import { DebugAsserts } from '../../utils/DebugAsserts';
import { AbcName } from '../../model/abc/AbcName';
import { HaplerConfigs } from '../../HaplerConfigs';

const logger = Logger.getLogger(LOG_MODULE_TYPE.HAPLER, 'CodeParser');

export type CodeFileContent = {
    name: string;
    code: any[];
};

export class CodeParser {
    static readonly CODE_EXT = '.json';
    static readonly ENTRY_NAME = '.func_main_0';
    static readonly DEFAULT_ASYNC_READ_CONCURRENCY = 64;

    codeDir: string;
    abcProj: AbcProj;

    constructor(abcProj: AbcProj, codeDir: string) {
        this.codeDir = codeDir;
        this.abcProj = abcProj;
    }

    static fromPath(abcProj: AbcProj, codeDir: string) {
        let parse = new CodeParser(abcProj, codeDir);
        parse.parse();
    }

    static async fromPathAsync(abcProj: AbcProj, codeDir: string): Promise<void> {
        const codeFiles = await CodeParser.readCodeFilesAsync(codeDir);
        CodeParser.fromCodeFiles(abcProj, codeFiles);
    }

    static fromCodeFiles(abcProj: AbcProj, codeFiles: CodeFileContent[]): void {
        let parse = new CodeParser(abcProj, '');
        parse.parseFunctionFiles(codeFiles);
    }

    static async readCodeFilesAsync(codeDir: string, concurrency: number = CodeParser.DEFAULT_ASYNC_READ_CONCURRENCY): Promise<CodeFileContent[]> {
        const files = (await fs.promises.readdir(codeDir, { withFileTypes: true }))
            .filter(f => f.isFile() && f.name.endsWith(CodeParser.CODE_EXT));
        const results: CodeFileContent[] = new Array(files.length);
        let nextIndex = 0;

        async function readOne(index: number): Promise<void> {
            const f = files[index];
            const name = f.name.slice(0, -CodeParser.CODE_EXT.length) as string;
            const fpath = path.join(codeDir, f.name);
            results[index] = {
                name,
                code: JSON.parse(await fs.promises.readFile(fpath, 'utf8')),
            };
        }

        async function worker(): Promise<void> {
            while (nextIndex < files.length) {
                const index = nextIndex++;
                await readOne(index);
            }
        }

        await Promise.all(Array.from(
            { length: Math.min(Math.max(1, concurrency), files.length) },
            () => worker()
        ));
        return results;
    }

    parse() {
        this.parseFunctions();
    }


    parseFunctions() {
        for (let f of fs.readdirSync(this.codeDir, { withFileTypes: true })) {
            if (f.isFile() && f.name.endsWith(CodeParser.CODE_EXT)) {
                const name = f.name.slice(0, -CodeParser.CODE_EXT.length) as string;
                const fpath = path.join(this.codeDir, f.name);
                this.parseFunctionFiles([{
                    name,
                    code: JSON.parse(fs.readFileSync(fpath, 'utf8')),
                }]);
            }
        }
    }

    parseFunctionFiles(codeFiles: CodeFileContent[]): void {
        for (let f of codeFiles) {
            DebugAsserts.assert(this.abcProj.modules.has(f.name), `${f.name} must in modules`);
            if (HaplerConfigs.SKIP_LIB_FILE && AbcName.isLibFile(f.name)) {
                logger.debug(`skip lib file ${f.name}`);
                continue;
            }
            for (let m of f.code) {
                this.parseFunction(m);
            }
        }
    }

    parseFunction(obj: any) {
        logger.debug(obj['name']);
        let func = new AbcFunc(obj['name'], obj['sign'], obj['id'], obj['params_num'], obj['regs_num']);
        // add entry block first
        let block = func.block('entry');
        // let block = func.block('block0');
        for (let [index, inst] of obj['instructions'].entries()) {
            let label: string = inst['label'];
            if (label) {
                logger.debug(label);
                block = func.block(label);
            }
            let abcInst = this.parseInst(inst);
            block.append(abcInst);
            if (index < obj['instructions'].length - 1 &&
                !obj['instructions'][index + 1]['label'] &&
                (abcInst.hasFlag(AbcFlags.JUMP) || abcInst.hasFlag(AbcFlags.COND) || abcInst.hasFlag(AbcFlags.RETURN) || abcInst.hasFlag(AbcFlags.THROWING))) {
                const newBlockLabel = `label_${index}`;
                logger.debug(`label_${index}`);
                block = func.block(newBlockLabel);
            }
        }
        const blocks = func.body.blocks;
        for (let trap_ of obj['try_catch']) {
            let tries: AbcBlock[] = this.getBlockSection(blocks, trap_['try_begin_label'], trap_['try_end_label']);
            let catches: AbcBlock[] = this.getBlockSection(blocks, trap_['catch_begin_label'], trap_['catch_end_label']);

            func.body.addTrap(trap_['exception_record'], tries, catches);
        }
        if (this.abcProj.funcs.has(func.id)) {
            logger.warn(`function ${func.name} ${func.id} already exists`);
        }
        if (func.name.endsWith(CodeParser.ENTRY_NAME)){
            let name = func.name.slice(0, -CodeParser.ENTRY_NAME.length) as string;
            if (this.abcProj.entries.has(name)) {
                logger.warn(`entry ${name} ${func.name} already exists`);
            }
            this.abcProj.entries.set(name,func.id);
        }
        this.abcProj.funcs.set(func.id, func);
        this.abcProj.nameToSign.set(func.name, func.sign);
    }

    getBlockSection(blocks: AbcBlock[], startLabel: string, endLabel: string): AbcBlock[] {
        let ret: AbcBlock[] = [];
        let adding = false;
        for (let i = 0; i < blocks.length; i++) {
            if (blocks[i].label === endLabel) {
                break;
            }
            if (blocks[i].label === startLabel) {
                adding = true;
            }
            if (adding) {
                ret.push(blocks[i]);
                // 存在catch_end_label为空字符串的情况，则catch块中仅包含catch_begin_label
                if (endLabel.trim() === '') {
                    break;
                }
            }

        }
        return ret;
    }

    parseInst(obj: any): AbcInst {
        let inst = new AbcInst(
            ArkOpHelper.fromIndex(obj['opcode']),
            obj['imms'],
            obj['regs'],
            obj['ids'],
            obj['flag'],
            obj['instStr']);
        return inst;
    }
}
