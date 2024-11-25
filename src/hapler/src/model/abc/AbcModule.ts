import { BlobOptions } from "buffer";
import { Asserts } from "../../utils/Asserts";

export class AbcModule {
    id:number;
    name:string;
    moduleRecordIdx:string = "";
    paramsNum:number;
    conflict:boolean;
    bodyPresence:boolean;
    imports: AbcImport[] = [];
    exports: AbcExport[] = [];

    constructor(id:number, name:string, paramsNum:number, conflict:boolean, bodyPresence:boolean) {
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

    importAt(index:number) :AbcImport {
        return Asserts.todo("unfinished import");
    } 

    exportAt(index:number) :AbcExport {
        return Asserts.todo("unfinished export");
    }

    setModuleRecordIdx(moduleRecordIdx:string) {
        this.moduleRecordIdx = moduleRecordIdx;
    }
}

export class AbcImport {
    localName:string;
    importName:string;
    moduleRequest:string;
    constructor(localName:string, importName:string, moduleRequest:string){
        this.importName = importName;
        this.localName = localName;
        this.moduleRequest = moduleRequest;
    }
}
export class AbcExport {
    localName:string;
    exportName:string;
    constructor(localName:string, exportName:string){
        this.exportName = exportName;
        this.localName = localName;
    }
}