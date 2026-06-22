import fs from 'fs';
import Logger, { LOG_MODULE_TYPE } from '../../../utils/logger';
import { AbcExport, AbcImport, AbcModule } from '../../model/abc/AbcModule';
import { AbcProj } from '../../model/abc/AbcProj';
import { Asserts } from '../../utils/Asserts';
import { DebugAsserts } from '../../utils/DebugAsserts';
import { AbcName } from '../../model/abc/AbcName';

export enum ModuleTag {
    REGULAR_IMPORT = 'REGULAR_IMPORT',
    NAMESPACE_IMPORT = 'NAMESPACE_IMPORT',
    LOCAL_EXPORT = 'LOCAL_EXPORT',
    INDIRECT_EXPORT = 'INDIRECT_EXPORT',
    STAR_EXPORT = 'STAR_EXPORT'
}

const logger = Logger.getLogger(LOG_MODULE_TYPE.HAPLER, 'RecordParser');

export class RecordParser {
    records: any;
    literals: any;
    // moduleIndex -> { imports, exports }
    literalMap: Map<string, { imports: AbcImport[]; exports: AbcExport[] }> = new Map();
    // es style modules
    modules: Array<AbcModule> = [];
    // commonjs style modules
    commonjs: Array<AbcModule> = [];

    constructor(records: any, literals: any) {
        this.records = records;
        this.literals = literals;
    }

    static fromPath(proj: AbcProj, recordPath: string, literalPath: string) {
        let records = JSON.parse(fs.readFileSync(recordPath, 'utf8'));
        let literals = JSON.parse(fs.readFileSync(literalPath, 'utf8'));
        RecordParser.fromObjects(proj, records, literals);
    }

    static async fromPathAsync(proj: AbcProj, recordPath: string, literalPath: string): Promise<void> {
        const [records, literals] = await Promise.all([
            fs.promises.readFile(recordPath, 'utf8').then(text => JSON.parse(text)),
            fs.promises.readFile(literalPath, 'utf8').then(text => JSON.parse(text)),
        ]);
        RecordParser.fromObjects(proj, records, literals);
    }

    static fromObjects(proj: AbcProj, records: any, literals: any): void {
        let parser = new RecordParser(records, literals);
        parser.parse();
        for (let m of parser.modules) {
            proj.modules.set(m.name, m);
        }
        for (let m of parser.commonjs) {
            proj.modules.set(m.name, m);
        }
    }

    parse() {
        this.parseRecords();
        this.parseLiterals();
    }

    parseRecords() {
        for (let r of this.records) {
            this.parseRecord(r);
        }
    }

    parseRecord(obj: any) {
        // todo: fix this condition
        if (AbcName.isSysFile(obj['name'])) {
            return;
        }
        let module_ = new AbcModule(obj['id'], obj['name'], obj['name_path'], obj['params_num'], obj['conflict'], obj['body_presence']);
        const cjs = obj['field_list']['isCommonjs'] === '0x1';
        const mri = obj['field_list']['moduleRecordIdx'] as string;
        if (mri) {
            DebugAsserts.assertTrue(mri, `must have moduleRecordIdx in ${module_.name}`);
            module_.setModuleRecordIdx(mri);
            this.modules.push(module_);
        } else {
            this.commonjs.push(module_);
        }
    }

    parseLiterals() {
        for (let m of this.literals) {
            this.parseLiteral(m);
        }
        for (let module_ of this.modules) {
            this.applyLiteralToModule(module_);
        }
    }

    parseLiteral(obj: any) {
        if (obj['type'] === 'module') {
            let index = obj['id'].replace(/.*\s+(0x[a-fA-F0-9]+)/, '$1');
            let imports_: AbcImport[] = [];
            let exports_: AbcExport[] = [];

            for (let moduleTag of obj['modules']) {
                moduleTag = moduleTag.trim();
                if (moduleTag.startsWith('ModuleTag')) {
                    const parts = this.parseModuleTag(moduleTag);
                    if (parts.tag === ModuleTag.REGULAR_IMPORT) {
                        imports_.push(new AbcImport(parts.localName!, parts.importName!, parts.moduleRequest!));
                    } else if (parts.tag === ModuleTag.NAMESPACE_IMPORT) {
                        imports_.push(new AbcImport(parts.localName!, AbcExport.NS, parts.moduleRequest!));
                    } else if (parts.tag === ModuleTag.LOCAL_EXPORT) {
                        exports_.push(new AbcExport(parts.localName!, parts.exportName!));
                    } else if (parts.tag === ModuleTag.INDIRECT_EXPORT) {
                        exports_.push(new AbcExport(parts.importName!, parts.exportName!, parts.moduleRequest!));
                    } else if (parts.tag === ModuleTag.STAR_EXPORT) {
                        exports_.push(new AbcExport(AbcExport.NS, AbcExport.NS, parts.moduleRequest!));
                    } else {
                        Asserts.unreachable(`unknown tag ${parts.tag}`);
                    }
                } else if (moduleTag.startsWith('MODULE_REQUEST_ARRAY')) {
                    logger.debug(`ignore module ${moduleTag}`);
                } else {
                    Asserts.unreachable(`unknown tag ${moduleTag}`);
                }
            }

            this.literalMap.set(index, { imports: imports_, exports: exports_ });
        }
    }

    applyLiteralToModule(module_: AbcModule) {
        const literal = this.literalMap.get(module_.moduleRecordIdx);
        if (literal) {
            module_.setImports(literal.imports);
            module_.setExports(literal.exports);
        }
    }

    private parseModuleTag(moduleTag: string): {
        tag: string;
        localName?: string;
        importName?: string;
        exportName?: string;
        moduleRequest?: string;
    } {
        const parts = moduleTag.split(',');

        let tag = '';
        let localName = '';
        let importName = '';
        let exportName = '';
        let moduleRequest = '';

        for (let part of parts) {
            part = part.trim();
            if(!part){
                continue;
            }
            const [key, value] = part.split(': ').map(s => s.trim());
            switch (key) {
                case 'local_name': {
                    localName = value;
                    break;
                }
                case 'import_name': {
                    importName = value;
                    break;
                }
                case 'export_name': {
                    exportName = value;
                    break;
                }
                case 'module_request': {
                    moduleRequest = value;
                    break;
                }
                case 'ModuleTag': {
                    tag = value;
                    break;
                }
                default: {
                    Asserts.unreachable(`unknown tag ${tag}`);
                }
            }
        }

        if (tag === ModuleTag.REGULAR_IMPORT) {
            DebugAsserts.assertTrue(localName && importName && moduleRequest, `Invalid ModuleTag.${tag} tag: ${moduleTag}`);
            return { tag, localName, importName, moduleRequest };
        } else if (tag === ModuleTag.LOCAL_EXPORT) {
            DebugAsserts.assertTrue(localName && exportName, `Invalid ModuleTag.${tag} tag: ${moduleTag}`);
            return { tag, localName, exportName };
        } else if (tag === ModuleTag.INDIRECT_EXPORT) {
            DebugAsserts.assertTrue(importName && exportName && moduleRequest, `Invalid ModuleTag.${tag} tag: ${moduleTag}`);
            return { tag, importName, exportName, moduleRequest };
        } else if (tag === ModuleTag.NAMESPACE_IMPORT) {
            DebugAsserts.assertTrue(localName && moduleRequest, `Invalid ModuleTag.${tag} tag: ${moduleTag}`);
            return { tag, localName, moduleRequest };
        } else if (tag === ModuleTag.STAR_EXPORT) {
            DebugAsserts.assertTrue(moduleRequest, `Invalid ModuleTag.${tag} tag: ${moduleTag}`);
            return { tag, moduleRequest };
        } else {
            return Asserts.unreachable(`unknown tag ${tag}`);
        }
    }
}
