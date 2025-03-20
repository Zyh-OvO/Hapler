import { MirExport, MirImport } from "../../builder/mir/ModuleBuilder";
import { MirFunc } from "./MirFunc";

export class MirModule {
    entry: MirFunc;
    name: string;
    imports: MirImport[];
    exports: MirExport[];
    constructor(name: string, entry: MirFunc) {
        this.entry = entry;
        this.name = name;
        this.imports = [];
        this.exports = [];
    }

    addImport(import_: MirImport) {
        this.imports.push(import_);
    }

    addExport(export_: MirExport) {
        this.exports.push(export_);
    }
}