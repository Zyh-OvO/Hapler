import { ArkField, FieldCategory } from "../../model/arkir/ArkField";
import { FieldSignature } from "../../model/arkir/ArkSignature";
import { UnknownType } from "../../model/arkir/base/Type";
import { MirField } from "../../model/mir/MirClass";
import { ArkClassBuilder } from "./ArkClassBuilder";
import { ArkFileBuilder } from "./ArkFileBuilder";

export class ArkFieldBuilder {
    arkFileBuilder: ArkFileBuilder;
    arkClassBuilder?: ArkClassBuilder;
    private field: ArkField;
    constructor(arkFileBuilder: ArkFileBuilder, mirField: MirField, arkClassBuilder: ArkClassBuilder) {
        this.arkFileBuilder = arkFileBuilder;
        this.arkClassBuilder = arkClassBuilder;
        this.field = new ArkField();
        let fieldSig = new FieldSignature(mirField.name, this.arkClassBuilder.arkClass.getSignature(), UnknownType.getInstance());
        this.field.setCategory(FieldCategory.PROPERTY_DECLARATION);
        this.field.setDeclaringArkClass(this.arkClassBuilder.arkClass);
        this.field.setSignature(fieldSig);
    }
    build(): ArkField {
        return this.field;
    }
}
