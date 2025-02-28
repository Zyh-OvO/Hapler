import { ArkBody } from "../../model/arkir/ArkBody";
import { ArkMethod } from "../../model/arkir/ArkMethod";
import { MethodSignature, MethodSubSignature } from "../../model/arkir/ArkSignature";
import { Local } from "../../model/arkir/base/Local";
import { Type, UnknownType } from "../../model/arkir/base/Type";
import { Cfg } from "../../model/arkir/Cfg";
import { MirStmt, MirVar } from "../../model/mir/Mir";
import { MirFunc } from "../../model/mir/MirFunc";
import { ArkBlockBuilder } from "./ArkBlockBuilder";
import { ArkClassBuilder } from "./ArkClassBuilder";
import { ArkFileBuilder } from "./ArkFileBuilder";

export class ArkMethodBuilder {
    arkFileBuilder: ArkFileBuilder;
    mirFunc: MirFunc;
    arkMethod: ArkMethod;
    mirVar2Local: Map<MirStmt, Local> = new Map();
    tmpVarSum: number = 0;

    constructor(arkFileBuilder: ArkFileBuilder, mirFunc: MirFunc, arkClassBuilder?: ArkClassBuilder) {
        this.arkFileBuilder = arkFileBuilder;
        this.mirFunc = mirFunc;
        this.arkMethod = new ArkMethod();
        this.arkMethod.setBody(new ArkBody(new Set(), new Cfg()));
        let classSig;
        if (arkClassBuilder) {
            classSig = arkClassBuilder.arkClass.getSignature();
        }
        else {
            classSig = arkFileBuilder.getDefaultClass().getSignature();
        }
        this.arkMethod.setSignature(new MethodSignature(classSig, new MethodSubSignature(this.mirFunc.name, [], UnknownType.getInstance())));
    }

    getOrInit(mirVar: MirVar): Local {
        if (!this.mirVar2Local.has(mirVar)) {
            this.mirVar2Local.set(mirVar, new Local(mirVar.name));
        }
        return this.mirVar2Local.get(mirVar)!;
    }

    setMirLocal(mirVar: MirStmt, local: Local) {
        this.mirVar2Local.set(mirVar, local);
    }

    getNextTmpVar(): number {
        return this.tmpVarSum++;
    }

    build(): ArkMethod {
        for (let block of this.mirFunc.blocks) {
            let arkBlockBuilder = new ArkBlockBuilder(this, block);
            this.arkMethod.getBody()?.getCfg().addBlock(arkBlockBuilder.build());
        }
        // todo：添加block之间的边
        return this.arkMethod;
    }
}