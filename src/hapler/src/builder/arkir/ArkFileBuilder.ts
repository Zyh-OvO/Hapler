import { ArkClass, ArkClassType } from "../../model/arkir/ArkClass";
import { ArkFile } from "../../model/arkir/ArkFile";
import { ArkMethod } from "../../model/arkir/ArkMethod";
import { MirModule } from "../../model/mir/MirModule";
import { ArkBuilder } from "./ArkBuilder";
import { ArkMethodBuilder } from "./ArkMethodBuilder";

export class ArkFileBuilder {
    arkBuilder: ArkBuilder;
    mirModule: MirModule;
    defaultClass: ArkClass;
    arkFile: ArkFile;
    constructor(arkBuilder: ArkBuilder, mirModule: MirModule) {
        this.arkBuilder = arkBuilder;
        this.mirModule = mirModule;
        this.defaultClass = new ArkClass("DefaultClass",ArkClassType.CLASS);
        this.arkFile = new ArkFile(mirModule.name);
        this.arkFile.setDefaultClass(this.defaultClass);
    }
    getDefaultClass(): ArkClass{
        return this.defaultClass;
    }
    build(): ArkFile{
        let entry = this.mirModule.entry;
        let methodBuilder = new ArkMethodBuilder(this,entry);
        let arkMethod = methodBuilder.build();
        this.getDefaultClass().setDefaultArkMethod(arkMethod);
        return this.arkFile;
    }
}