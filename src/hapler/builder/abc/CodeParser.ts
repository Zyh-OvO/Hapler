import * as fs from 'fs';
import { AbcProj } from '../../model/abc/AbcProj';
import { AbcFunc } from '../../model/abc/AbcFunc';
import { AbcInst } from '../../model/abc/AbcInst';
import { AbcOp, ArkOpHelper } from '../../model/abc/AbcOp';
import { AbcBlock } from '../../model/abc/AbcBlock';
import { AbcFlags } from '../../model/abc/AbcFlags';
import Logger, { LOG_MODULE_TYPE } from '../../../utils/logger';
import { AbcExport, AbcImport, AbcModule } from '../../model/abc/AbcModule';
import { DebugAsserts } from '../../utils/DebugAsserts';
import path from 'path';

const logger = Logger.getLogger(LOG_MODULE_TYPE.HAPLER, 'JsonParser');

export class CodeParser {
    records: any;
    codeDir: string;
    literals: any;
    abcProj: AbcProj;

    constructor(codeDir: string, records: any, literals: any) {
        this.codeDir = codeDir;
        this.records = records;
        this.literals = literals;
        this.abcProj = new AbcProj();
    }

    static fromPath(codeDir: string, recordPath: string, literalsPath: string): AbcProj {
        let records = JSON.parse(fs.readFileSync(recordPath, 'utf8'));
        let literals = JSON.parse(fs.readFileSync(literalsPath, 'utf8'));
        let parse = new CodeParser(codeDir, records, literals);
        parse.parse();
        return parse.abcProj;
    }

    parse() {
        this.parseRecords();
        this.parseFunctions();
        this.parseLiterals();
    }

    parseFunctions() {
        for (let f of fs.readdirSync(this.codeDir, { withFileTypes: true })) {
            if (f.isFile() && f.name.endsWith('.json')) {
                const fpath = path.join(this.codeDir, f.name);
                let code = JSON.parse(fs.readFileSync(fpath, 'utf8'));
                for (let m of code) {
                    this.parseFunction(m);
                }
            }
        }
    }

    parseFunction(obj: any) {
        logger.debug(obj['name']);
        // console.log(obj["name"])
        let func = new AbcFunc(obj['name'], obj['sign'], obj['id'], obj['params_num'], obj['regs_num']);
        let entry = func.block('entry');
        let block = func.block('block0');
        for (let [index, inst] of obj['instructions'].entries()) {
            let label: string = inst['label'];
            if (label) {
                logger.debug(label);
                // console.log(label)
                block = func.block(label);
            }
            let abcInst = this.parseInst(inst);
            block.append(abcInst);
            if (index < obj['instructions'].length - 1 &&
                !obj['instructions'][index + 1]['label'] &&
                (abcInst.hasFlag(AbcFlags.JUMP) || abcInst.hasFlag(AbcFlags.COND) || abcInst.hasFlag(AbcFlags.RETURN) || abcInst.hasFlag(AbcFlags.THROWING))) {
                const newBlockLabel = `label_${index}`;
                logger.debug(`label_${index}`);
                // console.log(`label_${index}`)
                block = func.block(newBlockLabel);
            }
        }
        const blocks = func.body.blocks;
        for (let trap_ of obj['try_catch']) {
            let tries: AbcBlock[] = this.getBlockSection(blocks, trap_['try_begin_label'], trap_['try_end_label']);
            let catches: AbcBlock[] = this.getBlockSection(blocks, trap_['catch_begin_label'], trap_['catch_end_label']);

            func.body.addTrap(trap_['exception_record'], tries, catches);
        }
        let exit = func.block('exit');
        this.abcProj.funcs.set(func.sign, func);
        if (this.abcProj.nameToSign.has(func.name)) {
            DebugAsserts.assert(false, `Function ${func.name} already exists`);
        }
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
        // console.log(inst);
        return inst;
    }

    parseRecords() {
        for (let r of this.records) {
            this.parseRecord(r);
        }
    }

    parseRecord(obj: any) {
        logger.debug(obj['name']);
        if (!obj['name'].startsWith('_') && !obj['name'].startsWith('@')) {
            let module_ = new AbcModule(obj['id'], obj['name'], obj['params_num'], obj['conflict'], obj['body_presence']);
            module_.setModuleRecordIdx(obj['field_list']['moduleRecordIdx']);
            this.abcProj.modules.set(module_.name, module_);
        }
    }

    parseLiterals() {
        for (let l of this.literals) {
            this.parseLiteral(l);
        }
    }

    parseLiteral(obj: any) {
        if (obj['type'] === 'module') {
            let index = obj['id'].replace(/.*\s+(0x[a-fA-F0-9]+)/, '$1');
            let module_ = this.abcProj.findModuleByModuleRecordIdx(index);
            if (module_) {
                let imports_: AbcImport[] = [];
                let exports_: AbcExport[] = [];

                for (let moduleTag of obj['modules']) {
                    if (moduleTag.trim().startsWith('MODULE_REQUEST_ARRAY')) {
                        continue;
                    }
                    const parts = this.parseModuleTag(moduleTag);
                    if (parts.tag === 'REGULAR_IMPORT') {
                        imports_.push(new AbcImport(parts.localName!, parts.importName!, parts.moduleRequest!));
                    } else if (parts.tag === 'LOCAL_EXPORT') {
                        exports_.push(new AbcExport(parts.localName!, parts.exportName!));
                    }
                }

                module_.setImports(imports_);
                module_.setExports(exports_);
            }
        }
    }

    private parseModuleTag(moduleTag: string): {
        tag: string;
        localName?: string;
        importName?: string;
        exportName?: string;
        moduleRequest?: string;
    } {
        moduleTag = moduleTag.trim();

        const parts = moduleTag.slice('ModuleTag:'.length).split(',');

        let tag = '';
        let localName = '';
        let importName = '';
        let exportName = '';
        let moduleRequest = '';

        for (let part of parts) {
            part = part.trim();
            if (part.startsWith('local_name:')) {
                localName = part.split(': ')[1].trim();
            } else if (part.startsWith('import_name:')) {
                const [key, value] = part.split(': ').map(s => s.trim());
                importName = value;
            } else if (part.startsWith('export_name:')) {
                const [key, value] = part.split(': ').map(s => s.trim());
                exportName = value;
            } else if (part.startsWith('module_request:')) {
                moduleRequest = part.split(': ')[1].trim();
                moduleRequest = moduleRequest.replace(':', '.');
            } else if (!tag) {
                tag = part.trim();
            }
        }

        if (tag === 'REGULAR_IMPORT') {
            if (!localName || !importName || !moduleRequest) {
                throw new Error(`Invalid REGULAR_IMPORT tag: ${moduleTag}`);
            }
            return { tag, localName: localName, importName: importName, moduleRequest: moduleRequest };
        } else if (tag === 'LOCAL_EXPORT') {
            if (!localName || !exportName) {
                throw new Error(`Invalid LOCAL_EXPORT tag: ${moduleTag}`);
            }
            return { tag, localName: localName, exportName: exportName };
        } else if (tag === 'INDIRECT_EXPORT') {
            if (!importName || !exportName || !moduleRequest) {
                throw new Error(`Invalid INDIRECT_EXPORT tag: ${moduleTag}`);
            }
            return { tag, importName: importName, exportName: exportName, moduleRequest: moduleRequest };
        } else if (tag === 'NAMESPACE_IMPORT') {
            return { tag };
        } else if (tag === 'STAR_EXPORT') {
            return { tag };
        }

        throw new Error(`Unknown tag type: ${tag}`);
    }

}