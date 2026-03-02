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
    // es style modules
    modules: Map<string, AbcModule> = new Map();
    // commonjs style modules
    commonjs: Array<AbcModule> = [];

    constructor(records: any, literals: any) {
        this.records = records;
        this.literals = literals;
    }

    static fromPath(proj: AbcProj, recordPath: string, literalPath: string) {
        let records = JSON.parse(fs.readFileSync(recordPath, 'utf8'));
        let literals = JSON.parse(fs.readFileSync(literalPath, 'utf8'));
        let parser = new RecordParser(records, literals);
        parser.parse();
        for (let m of parser.modules.values()) {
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
        if (cjs) {
            this.commonjs.push(module_);
        } else {
            DebugAsserts.assertTrue(mri, `must have moduleRecordIdx in ${module_.name}`);
            module_.setModuleRecordIdx(mri);
            this.modules.set(module_.moduleRecordIdx, module_);
        }
    }

    parseLiterals() {
        for (let m of this.literals) {
            this.parseLiteral(m);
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
                    // ignore request array
                    logger.debug(`ignore module ${moduleTag}`);
                } else {
                    Asserts.unreachable(`unknown tag ${moduleTag}`);
                }
            }

            let module_ = this.modules.get(index);
            if (module_) {
                module_.setImports(imports_);
                module_.setExports(exports_);
            } else {
                Asserts.unreachable(`unknown index ${index}`);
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
        const parts = moduleTag.split(',');

        let tag = '';
        let localName = '';
        let importName = '';
        let exportName = '';
        let moduleRequest = '';

        for (let part of parts) {
            part = part.trim();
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