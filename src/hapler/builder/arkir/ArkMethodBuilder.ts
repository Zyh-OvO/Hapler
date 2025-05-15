import { Local } from "../../../core/base/Local";
import { ArkThisRef } from "../../../core/base/Ref";
import { ArkAssignStmt } from "../../../core/base/Stmt";
import { AnyType, ArrayType, ClassType, UnknownType } from "../../../core/base/Type";
import { Value } from "../../../core/base/Value";
import { DEFAULT_ARK_METHOD_NAME } from "../../../core/common/Const";
import { BasicBlock } from "../../../core/graph/BasicBlock";
import { Cfg } from "../../../core/graph/Cfg";
import { ModifierType } from "../../../core/model/ArkBaseModel";
import { ArkBody } from "../../../core/model/ArkBody";
import { ArkMethod } from "../../../core/model/ArkMethod";
import { MethodSignature, MethodSubSignature } from "../../../core/model/ArkSignature";
import { MethodParameter } from "../../../core/model/builder/ArkMethodBuilder";
import { MirContext, MirLexVar, MirStmt, MirVar } from "../../model/mir/Mir";
import { MirBlock } from "../../model/mir/MirBlock";
import { MirMethodType } from "../../model/mir/MirClass";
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
    mirStmt2Value: Map<MirStmt, Value> = new Map();
    localSet: Set<Local> = new Set();
    tmpVarSum: number = 0;
    private mirBlock2ArkBlock: Map<MirBlock, BasicBlock> = new Map();

    constructor(arkFileBuilder: ArkFileBuilder, mirFunc: MirFunc, isStatic: boolean, arkClassBuilder?: ArkClassBuilder, mirMethodType?: MirMethodType) {
        this.arkFileBuilder = arkFileBuilder;
        this.arkClassBuilder = arkClassBuilder;
        this.mirFunc = mirFunc;
        this.arkMethod = new ArkMethod();
        this.arkMethod.setBody(new ArkBody(new Set(), new Cfg()));
        let classSig = this.getClassSignature();
        // set declaring class
        if (arkClassBuilder) {
            this.arkMethod.setDeclaringArkClass(arkClassBuilder.arkClass);
        } else {
            this.arkMethod.setDeclaringArkClass(arkFileBuilder.getDefaultClass());
        }
        // create method parameters
        let methodParas: MethodParameter[] = [];
        for (let i = 3; i < this.mirFunc.args.length; i++) {
            let arg = this.mirFunc.args[i];
            let para = new MethodParameter();
            if (arg instanceof MirVar) {
                para.setName(arg.name);
                para.setType(UnknownType.getInstance());
            } else if (arg instanceof MirContext && arg.symbol === MirContextSymbol.RestArgs) {
                para.setName(arg.name);
                para.setDotDotDotToken(true);
                para.setType(new ArrayType(AnyType.getInstance(), 1));
            } else {
                DebugAsserts.assert(false, "Unsupported arg type");
            }
            methodParas.push(para);
        }
        // set method name
        let methodName: string;
        if (this.mirFunc.name.includes('#')) {
            const parts = this.mirFunc.name.split('#');
            if (parts.length === 3 && parts[2] === '') {
                // 格式: com.example.kikakeyboard.entry.ets.model.KeyboardController.#15480595908312469483#
                methodName = `$AM${parts[1]}`;
            } else {
                // 格式: com.example.myapplication.entry.ets.case.class_complex.#3#hobbies
                methodName = parts[2];
            }
        } else {
            // 格式: com.example.kikakeyboard.entry.ets.model.KeyboardController.addLog
            methodName = this.mirFunc.name.split('.').pop() || this.mirFunc.name;
        }

        if (mirMethodType === MirMethodType.Getter) {
            methodName = `Get-${methodName}`;
        }
        if (mirMethodType === MirMethodType.Setter) {
            methodName = `Set-${methodName}`;
        }
        // set method signature
        this.arkMethod.setImplementationSignature(new MethodSignature(classSig, new MethodSubSignature(
            methodName,
            methodParas,
            UnknownType.getInstance(),
            isStatic,
        )));
        // set method modifiers
        if (isStatic) {
            this.arkMethod.setModifiers(ModifierType.STATIC);
        }
    }

    getClassSignature() {
        return this.arkClassBuilder?.arkClass.getSignature() ?? this.arkFileBuilder.getDefaultClass().getSignature();
    }

    getOrInit(mirVar: MirLocalType): Local {
        if (!this.mirVar2Local.has(mirVar)) {
            let local = new Local(mirVar.name);
            this.addLocal(local);
            this.mirVar2Local.set(mirVar, local);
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

    addLocal(local: Local) {
        this.localSet.add(local);
    }

    getValue(mirStmt: MirStmt) {
        return this.mirStmt2Value.get(mirStmt);
    }

    setValue(mirStmt: MirStmt, value: Value) {
        if (this.mirStmt2Value.has(mirStmt)) {
            Asserts.unreachable("mirStmt has a value");
        }
        this.mirStmt2Value.set(mirStmt, value);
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
            // if (block.label === "exit") {
            //     continue;
            // }
            this.arkMethod.getBody()?.getCfg().addBlock(arkBlock);
        }
        this.buildCfg();
        for (let local of this.localSet) {
            this.arkMethod.getBody()?.addLocal(local.getName(), local);
        }
        return this.arkMethod;
    }

    private buildCfg() {
        for (let mirBlock of this.mirFunc.blocks) {
            // if (mirBlock.label === "exit") {
            //     continue;
            // }
            let arkBlock = this.mirBlock2ArkBlock.get(mirBlock)!;
            for (let prev of mirBlock.prevs) {
                let preMirBlock = prev as MirBlock;
                // if (preMirBlock.label === "exit") {
                //     continue;
                // }
                arkBlock.addPredecessorBlock(this.mirBlock2ArkBlock.get(preMirBlock)!);
            }
            for (let next of mirBlock.nexts) {
                let nextMirBlock = next as MirBlock;
                // if (nextMirBlock.label === "exit") {
                //     continue;
                // }
                arkBlock.addSuccessorBlock(this.mirBlock2ArkBlock.get(nextMirBlock)!);
            }
        }
    }
}