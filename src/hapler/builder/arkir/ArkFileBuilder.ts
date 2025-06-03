import { DEFAULT_ARK_CLASS_NAME, DEFAULT_ARK_METHOD_NAME } from "../../../core/common/Const";
import { ArkClass, ClassCategory } from "../../../core/model/ArkClass";
import { ExportInfo } from "../../../core/model/ArkExport";
import { ArkFile, Language } from "../../../core/model/ArkFile";
import { ImportInfo } from "../../../core/model/ArkImport";
import { ArkMethod } from "../../../core/model/ArkMethod";
import { FileSignature, ClassSignature } from "../../../core/model/ArkSignature";
import { MirDefClass, MirDefFunc } from "../../model/mir/Mir";
import { MirModule } from "../../model/mir/MirModule";
import { ArkBuilder } from "./ArkBuilder";
import { ArkClassBuilder } from "./ArkClassBuilder";
import { ArkMethodBuilder } from "./ArkMethodBuilder";

export class ArkFileBuilder {
    arkBuilder: ArkBuilder;
    mirModule: MirModule;
    defaultClass?: ArkClass;
    arkFile: ArkFile;
    // record the ArkMethod corresponding to the independent MirDefFunc
    private mirDefFunc2ArkMethod: Map<MirDefFunc, ArkMethod> = new Map();
    // record the ArkClass corresponding to the MirDefClass
    private mirDefClass2ArkClass: Map<MirDefClass, ArkClass> = new Map();

    constructor(arkBuilder: ArkBuilder, mirModule: MirModule) {
        this.arkBuilder = arkBuilder;
        this.mirModule = mirModule;
        let filePath = this.moduleName2FilePath(mirModule.name);
        this.arkFile = new ArkFile(Language.TYPESCRIPT);
        this.arkFile.setScene(arkBuilder.scene);
        this.arkFile.setFileSignature(new FileSignature(arkBuilder.getProjectName(), filePath));
        this.arkFile.setProjectDir("/");
        this.arkFile.setFilePath(filePath);
    }

    private moduleName2FilePath(moduleName: string): string {
        return '/' + moduleName.replace(/^&|&$/g, '').replace(/\./g, '/');
    }

    getDefaultClass(): ArkClass {
        if (!this.defaultClass) {
            this.defaultClass = new ArkClass();
            this.defaultClass.setSignature(new ClassSignature(DEFAULT_ARK_CLASS_NAME, this.arkFile.getFileSignature()));
            this.defaultClass.setDeclaringArkFile(this.arkFile);
            this.defaultClass.setCategory(ClassCategory.CLASS);
            this.arkFile.setDefaultClass(this.defaultClass);
            this.arkFile.addArkClass(this.defaultClass);
        }
        return this.defaultClass;
    }

    getOrInitArkClass(mirDefClass: MirDefClass): ArkClass {
        let arkClass = this.mirDefClass2ArkClass.get(mirDefClass);
        if (!arkClass) {
            let builder = new ArkClassBuilder(this, mirDefClass);
            arkClass = builder.build();
            this.arkFile.addArkClass(arkClass);
            this.mirDefClass2ArkClass.set(mirDefClass, arkClass);
        }
        return arkClass;
    }

    getOrInitDfltClassMethod(mirDefFunc: MirDefFunc): ArkMethod {
        let arkMethod = this.mirDefFunc2ArkMethod.get(mirDefFunc);
        if (!arkMethod) {
            let builder = new ArkMethodBuilder(this, mirDefFunc.mirFunc, false);
            arkMethod = builder.build();
            this.getDefaultClass().addMethod(arkMethod);
            this.mirDefFunc2ArkMethod.set(mirDefFunc, arkMethod);
        }
        return arkMethod;
    }

    addAnonymousClass(): ArkClass {
        let arkClass = new ArkClass();
        arkClass.setCategory(ClassCategory.OBJECT);
        arkClass.setDeclaringArkFile(this.arkFile);
        arkClass.setSignature(new ClassSignature(`%AC${this.arkFile.getAnonymousClassNumber()}`, this.arkFile.getFileSignature()));
        this.arkFile.addArkClass(arkClass);
        return arkClass;
    }

    buildImportInfo() {
        for (let import_ of this.mirModule.imports) {
            let importInfo = new ImportInfo();
            importInfo.setDeclaringArkFile(this.arkFile);
            importInfo.setImportClauseName(import_.localName.name);
            if (import_.importName === "default") {
                importInfo.setImportType("Identifier");
            }
            else {
                importInfo.setImportType("NamedImports");
            }
            importInfo.setImportFrom(import_.moduleRequest);
            this.arkFile.addImportInfo(importInfo);
        }
    }

    buildExportInfo() {
        for (let export_ of this.mirModule.exports) {
            let exportInfo = new ExportInfo.Builder();
            exportInfo.declaringArkFile(this.arkFile);
            exportInfo.exportClauseName(export_.exportName);
            exportInfo.build();
            this.arkFile.addExportInfo(exportInfo.exportInfo);
        }
    }

    build(): ArkFile {
        let entry = this.mirModule.entry;
        entry.name = DEFAULT_ARK_METHOD_NAME;
        let methodBuilder = new ArkMethodBuilder(this, entry, false);
        let arkMethod = methodBuilder.build();
        this.getDefaultClass().setDefaultArkMethod(arkMethod);
        this.buildImportInfo();
        this.buildExportInfo();
        return this.arkFile;
    }
}