import { ArkBody } from "../../model/arkir/ArkBody";
import { ArkClass, ClassCategory } from "../../model/arkir/ArkClass";
import { ArkField, FieldCategory } from "../../model/arkir/ArkField";
import { ArkFile } from "../../model/arkir/ArkFile";
import { ArkMethod } from "../../model/arkir/ArkMethod";
import { ClassSignature, FieldSignature, FileSignature, MethodSignature, MethodSubSignature } from "../../model/arkir/ArkSignature";
import { Local } from "../../model/arkir/base/Local";
import { ArkInstanceFieldRef, ArkThisRef } from "../../model/arkir/base/Ref";
import { ArkAssignStmt } from "../../model/arkir/base/Stmt";
import { ClassType, UnknownType } from "../../model/arkir/base/Type";
import { BasicBlock } from "../../model/arkir/BasicBlock";
import { Cfg } from "../../model/arkir/Cfg";
import { DEFAULT_ARK_CLASS_NAME, UNKNOWN_PROJECT_NAME } from "../../model/arkir/Const";
import { MirModule } from "../../model/mir/MirModule";
import { ArkBuilder } from "./ArkBuilder";
import { ArkClassBuilder } from "./ArkClassBuilder";
import { ArkMethodBuilder } from "./ArkMethodBuilder";

export class ArkFileBuilder {
    arkBuilder: ArkBuilder;
    mirModule: MirModule;
    defaultClass?: ArkClass;
    arkFile: ArkFile;

    constructor(arkBuilder: ArkBuilder, mirModule: MirModule) {
        this.arkBuilder = arkBuilder;
        this.mirModule = mirModule;
        this.arkFile = new ArkFile();
        this.arkFile.setFileSignature(new FileSignature(arkBuilder.getProjectName(), this.mirModule.name));
    }

    getDefaultClass(): ArkClass {
        if (!this.defaultClass) {
            this.defaultClass = new ArkClass();
            this.defaultClass.setSignature(new ClassSignature(DEFAULT_ARK_CLASS_NAME, this.arkFile.getFileSignature()));
            this.arkFile.setDefaultClass(this.defaultClass);
            this.arkFile.addArkClass(this.defaultClass);
        }
        return this.defaultClass;
    }

    addArkClass(arkClass: ArkClass) {
        this.arkFile.addArkClass(arkClass);
    }

    addAnonymousClass(props: string[]): ArkClass {
        let arkClass = new ArkClass();
        arkClass.setCategory(ClassCategory.OBJECT);
        arkClass.setDeclaringArkFile(this.arkFile);
        arkClass.setSignature(new ClassSignature(`%AC${this.arkFile.getAnonymousClassNumber()}`, this.arkFile.getFileSignature()));
        this.arkFile.addArkClass(arkClass);

        

        // todo: add methods
        return arkClass;
    }

    build(): ArkFile {
        let entry = this.mirModule.entry;
        let methodBuilder = new ArkMethodBuilder(this, entry);
        let arkMethod = methodBuilder.build();
        this.getDefaultClass().setDefaultArkMethod(arkMethod);
        return this.arkFile;
    }
}