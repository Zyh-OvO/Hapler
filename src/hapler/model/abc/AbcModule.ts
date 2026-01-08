import { DebugAsserts } from '../../utils/DebugAsserts';

export class AbcModule {
    id: number;
    name: string;
    moduleRecordIdx: string = '';
    paramsNum: number;
    conflict: boolean;
    bodyPresence: boolean;
    imports: AbcImport[] = [];
    exports: AbcExport[] = [];

    constructor(id: number, name: string, paramsNum: number, conflict: boolean, bodyPresence: boolean) {
        this.id = id;
        this.name = name;
        this.paramsNum = paramsNum;
        this.conflict = conflict;
        this.bodyPresence = bodyPresence;
    }

    setImports(imports: AbcImport[]) {
        this.imports = imports;
    }

    setExports(exports: AbcExport[]) {
        this.exports = exports;
    }

    importAt(index: number): AbcImport {
        DebugAsserts.assert(index < this.imports.length, 'index out of bound');
        return this.imports[index];
    }

    exportAt(index: number): AbcExport {
        DebugAsserts.assert(index < this.exports.length, 'index out of bound');
        return this.exports[index];
    }

    setModuleRecordIdx(moduleRecordIdx: string) {
        this.moduleRecordIdx = moduleRecordIdx;
    }
}

export class AbcImport {
    //import deviceInfo from '@ohos.deviceInfo';
    localName: string;
    importName: string;
    moduleRequest: string;

    constructor(localName: string, importName: string, moduleRequest: string) {
        this.importName = importName;
        this.localName = localName;
        this.moduleRequest = moduleRequest;
    }

}

export class AbcExport {
    public static readonly NS = '*';
    public static readonly DFT = '*default*';

    localName: string;
    exportName: string;
    request_?: string;

    constructor(localName: string, exportName: string, request_?: string) {
        this.exportName = exportName;
        this.localName = localName;
        this.request_ = request_;
    }
}
