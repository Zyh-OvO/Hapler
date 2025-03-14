import { Local } from "../../../core/base/Local";
import { ArkThisRef } from "../../../core/base/Ref";
import { ArkAssignStmt } from "../../../core/base/Stmt";
import { ClassType, UnknownType } from "../../../core/base/Type";
import { Value } from "../../../core/base/Value";
import { BasicBlock } from "../../../core/graph/BasicBlock";
import { Cfg } from "../../../core/graph/Cfg";
import { ModifierType } from "../../../core/model/ArkBaseModel";
import { ArkBody } from "../../../core/model/ArkBody";
import { ArkMethod } from "../../../core/model/ArkMethod";
import { MethodSignature, MethodSubSignature } from "../../../core/model/ArkSignature";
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
            this.arkMethod.setDeclaringArkClass(arkClassBuilder.arkClass);
        }
        else {
            classSig = arkFileBuilder.getDefaultClass().getSignature();
            this.arkMethod.setDeclaringArkClass(arkFileBuilder.getDefaultClass());
        }
        this.arkMethod.setImplementationSignature(new MethodSignature(classSig, new MethodSubSignature(
            this.mirFunc.name.split('.').pop() || this.mirFunc.name,
            [],
            UnknownType.getInstance(),
            isStatic,
        )));
        if (isStatic) {
            this.arkMethod.setModifiers(ModifierType.STATIC);
        }
    }

    getClassSignature() {
        return this.arkClassBuilder?.arkClass.getSignature() ?? this.arkFileBuilder.getDefaultClass().getSignature();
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
        for (let [index, block] of this.mirFunc.blocks.entries()) {
            let arkBlockBuilder = new ArkBlockBuilder(this, block);
            let arkBlock = arkBlockBuilder.build();
            arkBlock.setId(index);
            if (index === 0) {
                let headThis = new ArkAssignStmt(this.getOrInit(this.mirFunc.getOrInitCtx(MirContextSymbol.This)), new ArkThisRef(new ClassType(this.getClassSignature())));
                arkBlock.addHead(headThis);
                this.arkMethod.getBody()?.getCfg().setStartingStmt(headThis);
            }
            this.mirBlock2ArkBlock.set(block, arkBlock);
            if (block.label === "exit") {
                continue;
            }
            this.arkMethod.getBody()?.getCfg().addBlock(arkBlock);
        }
        this.buildCfg();
        for (let [, local] of this.mirVar2Local) {
            this.arkMethod.getBody()?.addLocal(local.getName(), local);
        }
        for (let [, local] of this.value2Local) {
            this.arkMethod.getBody()?.addLocal(local.getName(), local);
        }
        return this.arkMethod;
    }

    private buildCfg() {
        for (let mirBlock of this.mirFunc.blocks) {
            if (mirBlock.label === "exit") {
                continue;
            }
            let arkBlock = this.mirBlock2ArkBlock.get(mirBlock)!;
            for (let prev of mirBlock.prevs) {
                let preMirBlock = prev as MirBlock;
                if (preMirBlock.label === "exit") {
                    continue;
                }
                arkBlock.addPredecessorBlock(this.mirBlock2ArkBlock.get(preMirBlock)!);
            }
            for (let next of mirBlock.nexts) {
                let nextMirBlock = next as MirBlock;
                if (nextMirBlock.label === "exit") {
                    continue;
                }
                arkBlock.addSuccessorBlock(this.mirBlock2ArkBlock.get(nextMirBlock)!);
            }
        }
    }
}