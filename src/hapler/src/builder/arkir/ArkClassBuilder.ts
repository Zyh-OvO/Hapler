import { ArkClass, ArkClassType } from "../../model/arkir/ArkClass";
import { ArkMethod } from "../../model/arkir/ArkMethod";
import { MirClass } from "../../model/mir/MirClass";
import { ArkFileBuilder } from "./ArkFileBuilder";
import { ArkMethodBuilder } from "./ArkMethodBuilder";

export class ArkClassBuilder{
    arkFileBuilder: ArkFileBuilder;
    mirClass: MirClass;
    arkClass: ArkClass;

    constructor(arkFileBuilder: ArkFileBuilder, mirClass: MirClass){
        this.mirClass = mirClass;
        this.arkFileBuilder = arkFileBuilder;
        this.arkClass = new ArkClass(mirClass.name,ArkClassType.CLASS);
    }
    build(): ArkClass{
        for(let prop of this.mirClass.props){
            let builder = new ArkMethodBuilder(this.arkFileBuilder,prop.func)
            this.arkClass.addMethod(builder.build());
        }
        return this.arkClass;
    }
}