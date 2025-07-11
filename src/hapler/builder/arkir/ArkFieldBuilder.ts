import { UnknownType } from "../../../core/base/Type";
import { ModifierType } from "../../../core/model/ArkBaseModel";
import { ArkField, FieldCategory } from "../../../core/model/ArkField";
import { FieldSignature } from "../../../core/model/ArkSignature";
import { MirField } from "../../model/mir/MirClass";
import { AbstractArkClassBuilder, ArkClassBuilder } from "./ArkClassBuilder";
import { ArkFileBuilder } from "./ArkFileBuilder";

abstract class AbstractArkFieldBuilder {
    arkFileBuilder: ArkFileBuilder;
    arkClassBuilder: AbstractArkClassBuilder;
    arkField: ArkField;

    constructor(arkFileBuilder: ArkFileBuilder, arkClassBuilder: AbstractArkClassBuilder) {
        this.arkFileBuilder = arkFileBuilder;
        this.arkClassBuilder = arkClassBuilder;
        this.arkField = new ArkField();
        this.arkField.setCategory(FieldCategory.PROPERTY_DECLARATION);
        this.arkField.setDeclaringArkClass(this.arkClassBuilder.arkClass);
    }
}

export class ArkFieldBuilder extends AbstractArkFieldBuilder {
    constructor(arkFileBuilder: ArkFileBuilder, arkClassBuilder: AbstractArkClassBuilder, mirField: MirField, isStatic: boolean) {
        super(arkFileBuilder, arkClassBuilder);
        let fieldSig = new FieldSignature(mirField.name, this.arkClassBuilder.arkClass.getSignature(), UnknownType.getInstance(), isStatic);
        this.arkField.setSignature(fieldSig);
        if (isStatic) {
            this.arkField.setModifiers(ModifierType.STATIC);
        }
    }

    build(): ArkField {
        return this.arkField;
    }
}

export class ArkObjFieldBuilder extends AbstractArkFieldBuilder {
    constructor(arkFileBuilder: ArkFileBuilder, arkClassBuilder: AbstractArkClassBuilder, propName: string) {
        super(arkFileBuilder, arkClassBuilder);
        let fieldSig = new FieldSignature(propName, this.arkClassBuilder.arkClass.getSignature(), UnknownType.getInstance());
        this.arkField.setSignature(fieldSig);
    }

    build(): ArkField {
        return this.arkField;
    }
}
