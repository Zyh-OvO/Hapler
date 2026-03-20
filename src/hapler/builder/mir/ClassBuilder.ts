import { AbcLit, AbcLitType } from '../../model/abc/AbcInst';
import { MirClass, MirMethod, MirMethodType } from '../../model/mir/MirClass';
import { DebugAsserts } from '../../utils/DebugAsserts';
import { FuncBuilder } from './FuncBuilder';
import { MirDefFunc, MirMeta, MirNum, MirObject, MirStmt, MirStr } from '../../model/mir/Mir';
import { MirFunc } from '../../model/mir/MirFunc';
import { Asserts } from '../../utils/Asserts';
import { MirBlock } from '../../model/mir/MirBlock';
import { LexEnv } from './LexStack';

export class ClassBuilder {
    funcBuilder: FuncBuilder;
    defEnv: LexEnv;

    constructor(funcBuilder: FuncBuilder, paraNum: number, defEnv: LexEnv) {
        this.funcBuilder = funcBuilder;
        this.defEnv = defEnv;
    }

    parseClass(ctor: number, lits: AbcLit[]): MirClass {
        let ctFunc = this.funcBuilder.defFuncById(ctor, this.defEnv);
        let instMethods: MirMethod[] = [];
        let statMethods: MirMethod[] = [];

        DebugAsserts.assert(lits.length > 0, 'lits.length > 0');
        DebugAsserts.assert(lits[lits.length - 1].litType === AbcLitType.INT, 'lits[lits.length - 1].litType === AbcLitType.INT');
        let instanceMethodNum = lits[lits.length - 1].value as number;

        let index = 0;
        while (index+2 < lits.length){
            const name = lits[index];
            const method = lits[index+1];
            const tag = lits[index+2];
            if (method.litType === AbcLitType.METHOD) {
                DebugAsserts.assert(typeof method.value === "number", 'method value must be a number');
                let methodId: number = method.value as number;
                DebugAsserts.assert(typeof name.value === "string", 'method value must be a number');
                let methodName: string = name.value as string;
                DebugAsserts.assert(tag.litType === AbcLitType.METHOD_AFFILIATE, 'lits[index + 1].litType === AbcLitType.METHOD_AFFILIATE');
                let propFunc = this.funcBuilder.defFuncById(methodId, this.defEnv);
                if (instMethods.length < instanceMethodNum) {
                    instMethods.push(new MirMethod(propFunc, MirMethodType.Function, methodName));
                } else {
                    statMethods.push(new MirMethod(propFunc, MirMethodType.Function, methodName));
                }
            }
            index += 3;
        }

        DebugAsserts.assert(instMethods.length === instanceMethodNum, 'props.length === instanceMethodNum');
        return new MirClass(ctFunc, instMethods, statMethods);
    }

    parseSendable(ctorId: number, lits: AbcLit[]): MirClass {
        let ctor = this.funcBuilder.defFuncById(ctorId, this.defEnv);
        let instMethods: MirMethod[] = [];
        let statMethods: MirMethod[] = [];

        DebugAsserts.assert(lits.length > 0, 'lits.length should larger than 0');
        const instanceMethodNum = 0;
        let index = 0;
        while (index+2 < lits.length){
            const name = lits[index];
            const method = lits[index+1];
            const tag = lits[index+2];
            if (method.litType === AbcLitType.METHOD) {
                DebugAsserts.assert(typeof method.value === "number", 'method value must be a number');
                let methodId: number = method.value as number;
                DebugAsserts.assert(typeof name.value === "string", 'method value must be a number');
                let methodName: string = name.value as string;
                DebugAsserts.assert(tag.litType === AbcLitType.METHOD_AFFILIATE, 'lits[index + 1].litType === AbcLitType.METHOD_AFFILIATE');
                let propFunc = this.funcBuilder.defFuncById(methodId, this.defEnv);
                if (instMethods.length < instanceMethodNum) {
                    instMethods.push(new MirMethod(propFunc, MirMethodType.Function, methodName));
                } else {
                    statMethods.push(new MirMethod(propFunc, MirMethodType.Function, methodName));
                }
            }
            index += 3;
        }

        return new MirClass(ctor, instMethods, statMethods);
    }

    parseObject(block: MirBlock, env: LexEnv, lits: AbcLit[]): MirObject {
        let properties: MirStmt[] = [];
        let index = 0;
        while (index < lits.length){
            const lit = lits[index];
            switch (lit.litType) {
                case AbcLitType.NULL_VALUE: {
                    properties.push(MirMeta.NULL);
                    break;
                }
                case AbcLitType.INT:
                case AbcLitType.UINT:
                case AbcLitType.FLOAT: {
                    properties.push(new MirNum(lit.value as number));
                    break;
                }
                case AbcLitType.STRING: {
                    properties.push(new MirStr(lit.value as string));
                    break;
                }
                case AbcLitType.METHOD:
                case AbcLitType.GENERATOR_METHOD:
                case AbcLitType.ASYNC_GENERATOR_METHOD: {
                    DebugAsserts.assert(typeof lit.value === "number", 'method value must be a number');
                    DebugAsserts.assert(index + 1 < lits.length, 'index + 1 < lits.length');
                    let methodId: number = lit.value as number;
                    const tag = lits[index + 1];
                    DebugAsserts.assert(tag.litType === AbcLitType.METHOD_AFFILIATE, 'lits[index + 1].litType === AbcLitType.METHOD_AFFILIATE');
                    let affiliate: number = tag.value as number;
                    let func: MirFunc = this.funcBuilder.defFuncById(methodId, env);
                    this.funcBuilder.addSubFunc(func);
                    let method = block.push(new MirDefFunc(func, affiliate, MirMeta.UNDEFINED));
                    properties.push(method);
                    break;
                }
                case AbcLitType.ACCESSOR: {
                    properties.push(MirMeta.UNDEFINED);
                    break;
                }
                case AbcLitType.METHOD_AFFILIATE: {
                    break;
                }
                default: {
                    Asserts.unreachable(`${lit.litType}: create object with buffer`);
                }
            }
            index ++;
        }
        return new MirObject(properties);
    }
}