import { ArkMethod } from "../../model/arkir/ArkMethod";
import { Local } from "../../model/arkir/base/Local";
import { MirVar } from "../../model/mir/Mir";
import { MirFunc } from "../../model/mir/MirFunc";
import { ArkBlockBuilder } from "./ArkBlockBuilder";
import { ArkFileBuilder } from "./ArkFileBuilder";

export class ArkMethodBuilder{
    arkFileBuilder: ArkFileBuilder;
    mirFunc: MirFunc;
    arkMethod: ArkMethod;
    mirVar2Local: Map<MirVar,Local> = new Map();

    constructor(arkFileBuilder: ArkFileBuilder,mirFunc: MirFunc){
        this.arkFileBuilder = arkFileBuilder;
        this.mirFunc = mirFunc;
        this.arkMethod = new ArkMethod();
    }

    build(): ArkMethod{
        for(let block of this.mirFunc.blocks){
            let arkBlockBuilder = new ArkBlockBuilder(this,block);
            arkBlockBuilder.build();
        }
        return this.arkMethod;
    }
}