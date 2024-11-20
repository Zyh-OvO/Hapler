import { ArkMethod } from "../../model/arkir/ArkMethod";
import { MirFunc } from "../../model/mir/MirFunc";
import { ArkBlockBuilder } from "./ArkBlockBuilder";
import { ArkFileBuilder } from "./ArkFileBuilder";

export class ArkMethodBuilder{
    arkFileBuilder: ArkFileBuilder;
    mirFunc: MirFunc;
    arkMethod: ArkMethod;

    constructor(arkFileBuilder: ArkFileBuilder,mirFunc: MirFunc){
        this.arkFileBuilder = arkFileBuilder;
        this.mirFunc = mirFunc;
        this.arkMethod = new ArkMethod(mirFunc.name);
    }

    build(): ArkMethod{
        for(let block of this.mirFunc.blocks){
            let arkBlockBuilder = new ArkBlockBuilder(this,block);
            arkBlockBuilder.build();
        }
        return this.arkMethod;
    }
}