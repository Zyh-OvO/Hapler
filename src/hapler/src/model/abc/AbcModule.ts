import { Asserts } from "../../utils/Asserts";
import { DebugAsserts } from "../../utils/DebugAsserts";

export class AbcModule {

    imports(): AbcImport[] {
        return [];
    }

    importAt(index:number) :AbcImport {
        return Asserts.todo("unfinished import");
    } 

    exports(): AbcExport[] {
        return [];
    }

    exportAt(index:number) :AbcExport {
        return Asserts.todo("unfinished export");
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