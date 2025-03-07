import { ModifierType } from "../../model/arkir/ArkBaseModel";
import { ArkBody } from "../../model/arkir/ArkBody";
import { ArkMethod } from "../../model/arkir/ArkMethod";
import { MethodSignature, MethodSubSignature } from "../../model/arkir/ArkSignature";
import { Local } from "../../model/arkir/base/Local";
import { UnknownType } from "../../model/arkir/base/Type";
import { Value } from "../../model/arkir/base/Value";
import { BasicBlock } from "../../model/arkir/BasicBlock";
import { Cfg } from "../../model/arkir/Cfg";
import { MirContext, MirLexVar, MirVar } from "../../model/mir/Mir";
import { MirBlock } from "../../model/mir/MirBlock";
import { MirFunc } from "../../model/mir/MirFunc";
import { MirContextSymbol } from "../../model/mir/MirOp";
import { Asserts } from "../../utils/Asserts";
import { DebugAsserts } from "../../utils/DebugAsserts";
import { ArkBlockBuilder } from "./ArkBlockBuilder";
import { ArkClassBuilder } from "./ArkClassBuilder";
import { ArkFileBuilder } from "./ArkFileBuilder";

type MirLocalType = MirVar | MirLexVar | MirContext;

export class ArkMethodBuilder {
    arkFileBuilder: ArkFileBuilder;
    arkClassBuilder?: ArkClassBuilder;
    mirFunc: MirFunc;
    arkMethod: ArkMethod;
    // 一个MirVar只会对应一个Local
    mirVar2Local: Map<MirLocalType, Local> = new Map();
    value2Local: Map<Value, Local> = new Map();
    tmpVarSum: number = 0;
    private mirBlock2ArkBlock: Map<MirBlock, BasicBlock> = new Map();

    constructor(arkFileBuilder: ArkFileBuilder, mirFunc: MirFunc, isStatic: boolean, arkClassBuilder?: ArkClassBuilder) {
        this.arkFileBuilder = arkFileBuilder;
        this.arkClassBuilder = arkClassBuilder;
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
        this.arkMethod.setSignature(new MethodSignature(classSig, new MethodSubSignature(
            this.mirFunc.name.split('.').pop() || this.mirFunc.name,
            [],
            UnknownType.getInstance(),
            isStatic,
        )));
        if (isStatic) {
            this.arkMethod.setModifiers(ModifierType.STATIC);
        }
    }

    getOrInit(mirVar: MirLocalType): Local {
        if (!this.mirVar2Local.has(mirVar)) {
            let localName = mirVar.name;
            this.mirVar2Local.set(mirVar, new Local(localName));
        }
        return this.mirVar2Local.get(mirVar)!;
    }

    setValueLocal(value: Value, local: Local) {
        if (this.value2Local.has(value)) {
            Asserts.unreachable("Value has been set local");
        }
        this.value2Local.set(value, local);
    }

    getNextTmpVar(): number {
        return this.tmpVarSum++;
    }

    build(): ArkMethod {
        for (let block of this.mirFunc.blocks) {
            let arkBlockBuilder = new ArkBlockBuilder(this, block);
            let arkBlock = arkBlockBuilder.build();
            this.mirBlock2ArkBlock.set(block, arkBlock);
            this.arkMethod.getBody()?.getCfg().addBlock(arkBlock);
        }
        this.buildCfg();
        return this.arkMethod;
    }

    private buildCfg() {
        for (let mirBlock of this.mirFunc.blocks) {
            let arkBlock = this.mirBlock2ArkBlock.get(mirBlock)!;
            for (let prev of mirBlock.prevs) {
                let preMirBlock = prev as MirBlock;
                arkBlock.addPredecessorBlock(this.mirBlock2ArkBlock.get(preMirBlock)!);
            }
            for (let next of mirBlock.nexts) {
                let nextMirBlock = next as MirBlock;
                arkBlock.addSuccessorBlock(this.mirBlock2ArkBlock.get(nextMirBlock)!);
            }
        }
    }
}