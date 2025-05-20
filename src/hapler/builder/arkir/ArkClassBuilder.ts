import { ArkClass, ClassCategory } from "../../../core/model/ArkClass";
import { ClassSignature } from "../../../core/model/ArkSignature";
import { MirDefClass, MirGet, MirLexVar, MirMeta, MirStmt, MirStr, MirVar } from "../../model/mir/Mir";
import { MirClass } from "../../model/mir/MirClass";
import { DebugAsserts } from "../../utils/DebugAsserts";
import { ArkFieldBuilder } from "./ArkFieldBuilder";
import { ArkFileBuilder } from "./ArkFileBuilder";
import { ArkMethodBuilder } from "./ArkMethodBuilder";

export class ArkClassBuilder {
    arkFileBuilder: ArkFileBuilder;
    mirClass: MirClass;
    arkClass: ArkClass;

    constructor(arkFileBuilder: ArkFileBuilder, mirDefClass: MirDefClass) {
        this.mirClass = mirDefClass.mirClass;
        this.arkFileBuilder = arkFileBuilder;
        this.arkClass = new ArkClass();
        this.arkClass.setCategory(ClassCategory.CLASS);
        this.arkClass.setDeclaringArkFile(arkFileBuilder.arkFile);
        this.arkClass.setSignature(new ClassSignature(this.mirClassName2ArkClassName(this.mirClass.name), arkFileBuilder.arkFile.getFileSignature()));
        this.addHeritageClassName(mirDefClass.parentClass());
    }

    private addHeritageClassName(mirStmt: MirStmt) {
        let name = '';
        if (mirStmt instanceof MirDefClass) {
            name = this.mirClassName2ArkClassName(mirStmt.mirClass.name);
        } else if (mirStmt === MirMeta.HOLE) {
            // do nothing
        } else if (mirStmt instanceof MirVar) {
            name = mirStmt.name;
        } else if (mirStmt instanceof MirLexVar) {
            name = mirStmt.name;
        } else if (mirStmt instanceof MirGet) {
            if (mirStmt.key() instanceof MirStr) {
                name = (mirStmt.key() as MirStr).value;
            }
        } else {
            DebugAsserts.assert(false, `ArkClassBuilder:addHeritageClassName: unexpected mirStmt type ${mirStmt.constructor.name}`);
        }
        if (name) {
            this.arkClass.addHeritageClassName(name);
        }
    }

    private mirClassName2ArkClassName(mirClassName: string): string {
        return mirClassName.replace(/.*\./, '');
    }

    build(): ArkClass {
        let builder = new ArkMethodBuilder(this.arkFileBuilder, this.mirClass.ctor, false, this);
        this.arkClass.addMethod(builder.build());
        for (let instMethod of this.mirClass.instMethods) {
            let builder = new ArkMethodBuilder(this.arkFileBuilder, instMethod.func, false, this, instMethod.methodType);
            this.arkClass.addMethod(builder.build());
        }
        for (let statMethod of this.mirClass.statMethods) {
            let builder = new ArkMethodBuilder(this.arkFileBuilder, statMethod.func, true, this, statMethod.methodType);
            this.arkClass.addMethod(builder.build());
        }
        for (let instField of this.mirClass.instFields) {
            let builder = new ArkFieldBuilder(this.arkFileBuilder, instField, this, false);
            this.arkClass.addField(builder.build());
        }
        for (let statField of this.mirClass.statFields) {
            let builder = new ArkFieldBuilder(this.arkFileBuilder, statField, this, true);
            this.arkClass.addField(builder.build());
        }
        return this.arkClass;
    }
}