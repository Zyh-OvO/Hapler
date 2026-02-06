import { DEFAULT_ARK_CLASS_NAME, DEFAULT_ARK_METHOD_NAME } from '../../../core/common/Const';
import { ArkClass, ClassCategory } from '../../../core/model/ArkClass';
import { ExportInfo, ExportType } from '../../../core/model/ArkExport';
import { ArkFile, Language } from '../../../core/model/ArkFile';
import { ImportInfo } from '../../../core/model/ArkImport';
import { ArkMethod } from '../../../core/model/ArkMethod';
import { ClassSignature, FileSignature } from '../../../core/model/ArkSignature';
import { MirDefClass, MirObject } from '../../model/mir/Mir';
import { MirClass } from '../../model/mir/MirClass';
import { MirFunc } from '../../model/mir/MirFunc';
import { MirModule } from '../../model/mir/MirModule';
import { ArkBuilder } from './ArkBuilder';
import { ArkClassBuilder, ArkObjClassBuilder } from './ArkClassBuilder';
import { ArkMethodBuilder } from './ArkMethodBuilder';
import Logger, { LOG_MODULE_TYPE } from '../../../utils/logger';
import { AbcExport } from '../../model/abc/AbcModule';

const logger = Logger.getLogger(LOG_MODULE_TYPE.HAPLER, 'ArkFileBuilder');

const NORMALIZED_SEP = '&';
const NS_SEP = ':';
const DOT_SEP = '.';

enum RequestPrefix {
    Bundle = '@bundle',
    Normalized = '@normalized',
}

export class ArkFileBuilder {
    arkBuilder: ArkBuilder;
    mirModule: MirModule;
    defaultClass?: ArkClass;
    arkFile: ArkFile;
    // record the ArkMethod corresponding to the independent MirFunc
    private mirFunc2ArkMethod_: Map<MirFunc, ArkMethod> = new Map();
    // record the ArkClass corresponding to the MirClass
    private mirClass2ArkClass_: Map<MirClass, ArkClass> = new Map();
    private closureCounter: number = 0;

    constructor(arkBuilder: ArkBuilder, mirModule: MirModule) {
        this.arkBuilder = arkBuilder;
        this.mirModule = mirModule;
        let filePath = this.bundle(mirModule.name);
        this.arkFile = new ArkFile(Language.ABC);
        this.arkFile.setScene(arkBuilder.scene);
        this.arkFile.setFileSignature(new FileSignature(arkBuilder.getProjectName(), filePath));
        this.arkFile.setProjectDir('/');
        this.arkFile.setFilePath(filePath);
    }

    get mirFunc2ArkMethod(): Map<MirFunc, ArkMethod> {
        return this.mirFunc2ArkMethod_;
    }

    get mirClass2ArkClass(): Map<MirClass, ArkClass> {
        return this.mirClass2ArkClass_;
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
        let arkClass = this.mirClass2ArkClass.get(mirDefClass.mirClass);
        if (!arkClass) {
            let builder = new ArkClassBuilder(this, mirDefClass);
            arkClass = builder.build();
            this.arkFile.addArkClass(arkClass);
        }
        return arkClass;
    }

    buildAnonymousClass(mirObject: MirObject): ArkClass {
        let objClassBuilder = new ArkObjClassBuilder(this, mirObject);
        let arkClass = objClassBuilder.build();
        this.arkFile.addArkClass(arkClass);
        return arkClass;
    }

    private bundle(request: string): string {
        return '/' + request.replace(/^&|&$/g, '').replace(/\./g, '/');
    }

    private normalized(request: string) {
        let parts = request.split(NORMALIZED_SEP);
        const tag = parts[0];
        const mod = parts[1];
        const bundle = parts[2];
        const path = parts[3];
        const version = parts[4];
        logger.debug(`${tag} ${mod} ${bundle} ${path} ${version}`);
        return `/${path}`;
    }

    private mapRequest(request: string): string {
        let [pre, tail] = request.split(':', 2);
        switch (pre) {
            case RequestPrefix.Bundle: {
                request = this.bundle(tail);
                break;
            }
            case RequestPrefix.Normalized: {
                request = this.normalized(tail);
                break;
            }
            default: {
                request = this.arkBuilder.sdkMap.map(request);
                request = request.replace(NS_SEP, DOT_SEP);
                break;
            }
        }
        return request;
    }

    private buildImportInfo() {
        for (let import_ of this.mirModule.imports) {
            let importInfo = new ImportInfo();
            importInfo.setDeclaringArkFile(this.arkFile);
            importInfo.setImportClauseName(import_.localName.name);
            if (import_.importName === AbcExport.DFT) {
                importInfo.setImportType('Identifier');
            } else if (import_.importName === AbcExport.NS) {
                importInfo.setNameBeforeAs(import_.importName);
                importInfo.setImportType('NamespaceImport');
            } else {
                importInfo.setNameBeforeAs(import_.importName);
                importInfo.setImportType('NamedImports');
            }

            let moduleRequest = this.mapRequest(import_.request);
            importInfo.setImportFrom(moduleRequest);

            this.arkFile.addImportInfo(importInfo);
        }
    }

    private buildExportInfo() {
        for (let export_ of this.mirModule.exports) {
            let exportInfo = new ExportInfo.Builder();
            exportInfo.declaringArkFile(this.arkFile);
            exportInfo.exportClauseName(export_.exportName);
            exportInfo.exportClauseType(ExportType.UNKNOWN);
            if (export_.exportName === AbcExport.DFT) {
                exportInfo.nameBeforeAs(export_.localName.name);
                exportInfo.exportClauseType(ExportType.NAME_SPACE);
            } else if (export_.localName.name.startsWith(AbcExport.NS_PREFIX)) {
                exportInfo.nameBeforeAs(AbcExport.NS);
            } else {
                exportInfo.nameBeforeAs(export_.localName.name);
            }
            if (export_.request) {
                let request = this.mapRequest(export_.request);
                exportInfo.exportFrom(request);
            }
            exportInfo.build();
            this.arkFile.addExportInfo(exportInfo.exportInfo);
        }
    }

    getClosureCounter(): number {
        return this.closureCounter++;
    }

    build(): ArkFile {
        logger.info(`build file ${this.mirModule.name}`);
        let entry = this.mirModule.entry;
        entry.name = DEFAULT_ARK_METHOD_NAME;
        let methodBuilder = new ArkMethodBuilder(this, entry, false);
        // create default class
        this.getDefaultClass().setDefaultArkMethod(methodBuilder.method());
        methodBuilder.build();
        this.buildImportInfo();
        this.buildExportInfo();
        return this.arkFile;
    }
}