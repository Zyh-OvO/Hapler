import { ModifierType } from "../../model/arkir/ArkBaseModel";
import { ArkField, FieldCategory } from "../../model/arkir/ArkField";
import { FieldSignature } from "../../model/arkir/ArkSignature";
import { UnknownType } from "../../model/arkir/base/Type";
import { MirField } from "../../model/mir/MirClass";
import { ArkClassBuilder } from "./ArkClassBuilder";
import { ArkFileBuilder } from "./ArkFileBuilder";

export class ArkFieldBuilder {
    arkFileBuilder: ArkFileBuilder;
    arkClassBuilder?: ArkClassBuilder;
    arkField: ArkField;
    constructor(arkFileBuilder: ArkFileBuilder, mirField: MirField, arkClassBuilder: ArkClassBuilder, isStatic: boolean) {
        this.arkFileBuilder = arkFileBuilder;
        this.arkClassBuilder = arkClassBuilder;
        this.arkField = new ArkField();
        let fieldSig = new FieldSignature(mirField.name, this.arkClassBuilder.arkClass.getSignature(), UnknownType.getInstance(), isStatic);
        this.arkField.setCategory(FieldCategory.PROPERTY_DECLARATION);
        this.arkField.setDeclaringArkClass(this.arkClassBuilder.arkClass);
        this.arkField.setSignature(fieldSig);
        if (isStatic) {
            this.arkField.setModifiers(ModifierType.STATIC);
        }
    }
    build(): ArkField {
        return this.arkField;
    }
}
