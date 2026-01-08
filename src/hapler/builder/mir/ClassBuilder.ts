import { AbcLit, AbcLitType } from '../../model/abc/AbcInst';
import { MirClass, MirMethod, MirMethodType } from '../../model/mir/MirClass';
import { DebugAsserts } from '../../utils/DebugAsserts';
import { FuncBuilder } from './FuncBuilder';
import { MirDefFunc, MirMeta, MirNum, MirObject, MirStmt, MirStr } from '../../model/mir/Mir';
import { MirFunc } from '../../model/mir/MirFunc';
import { Asserts } from '../../utils/Asserts';
import { MirBlock } from '../../model/mir/MirBlock';

export class ClassBuilder {
    funcBuilder: FuncBuilder;
    defIndex: number;
    constructor(funcBuilder: FuncBuilder, paraNum: number, defIndex: number) {
        this.funcBuilder = funcBuilder;
        this.defIndex = defIndex;
    }

    parseClass(ctor: string, lits: AbcLit[]): MirClass {
        let ctFunc = this.funcBuilder.defFuncBySign(ctor, this.defIndex);
        let instMethods: MirMethod[] = [];
        let statMethods: MirMethod[] = [];

        DebugAsserts.assert(lits.length > 0, "lits.length > 0");
        DebugAsserts.assert(lits[lits.length - 1].litType === AbcLitType.INT, "lits[lits.length - 1].litType === AbcLitType.INT");
        let instanceMethodNum = lits[lits.length - 1].value as number;

        for (let [index, lit] of lits.entries()) {
            if (lit.litType === AbcLitType.METHOD) {
                let shortName: string = lit.value as string;
                DebugAsserts.assert(index + 1 < lits.length, "index + 1 < lits.length");
                DebugAsserts.assert(lits[index + 1].litType === AbcLitType.METHOD_AFFILIATE, "lits[index + 1].litType === AbcLitType.METHOD_AFFILIATE");
                // let affiliate: number = lits[index + 1].value as number;
                // 替换ctFunc的最后一个字符串
                let name: string = ctFunc.name.replace(/([^\.]+)$/g, shortName);
                let propFunc = this.funcBuilder.defFuncByName(name, this.defIndex);
                if (instMethods.length < instanceMethodNum) {
                    instMethods.push(new MirMethod(propFunc, MirMethodType.Function, shortName));
                } else {
                    statMethods.push(new MirMethod(propFunc, MirMethodType.Function, shortName));
                }
            }
        }

        DebugAsserts.assert(instMethods.length === instanceMethodNum, "props.length === instanceMethodNum");
        return new MirClass(ctFunc, instMethods, statMethods);
    }

    parseSendable(ctorSign: string, lits: AbcLit[]): MirClass {
        let ctor = this.funcBuilder.defFuncBySign(ctorSign, this.defIndex);
        let instMethods: MirMethod[] = [];
        let statMethods: MirMethod[] = [];

        DebugAsserts.assert(lits.length > 0, 'lits.length should larger than 0');
        const instanceMethodNum = 0;
        for (const [index, lit] of lits.entries()) {
            if (lit.litType === AbcLitType.METHOD) {
                let shortName: string = lit.value as string;
                DebugAsserts.assert(index + 1 < lits.length, 'index + 1 < lits.length');
                DebugAsserts.assert(lits[index + 1].litType === AbcLitType.METHOD_AFFILIATE, 'lits[index + 1].litType === AbcLitType.METHOD_AFFILIATE');
                // let affiliate: number = lits[index + 1].value as number;
                // 替换ctFunc的最后一个字符串
                let name: string = ctor.name.replace(/([^\.]+)$/g, shortName);
                let propFunc = this.funcBuilder.defFuncByName(name, this.defIndex);
                if (instMethods.length < instanceMethodNum) {
                    instMethods.push(new MirMethod(propFunc, MirMethodType.Function, shortName));
                } else {
                    statMethods.push(new MirMethod(propFunc, MirMethodType.Function, shortName));
                }
            }
        }

        // DebugAsserts.assert(instMethods.length === instanceMethodNum, "props.length === instanceMethodNum");
        return new MirClass(ctor, instMethods, statMethods);
    }

    parseObject(block: MirBlock, currentIndex: number, lits: AbcLit[]): MirObject {
        let properties: MirStmt[] = [];
        for (let [index, lit] of lits.entries()) {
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
                case AbcLitType.METHOD: {
                    let shortName: string = lit.value as string;
                    DebugAsserts.assert(index + 1 < lits.length, 'index + 1 < lits.length');
                    DebugAsserts.assert(lits[index + 1].litType === AbcLitType.METHOD_AFFILIATE, 'lits[index + 1].litType === AbcLitType.METHOD_AFFILIATE');
                    let affiliate: number = lits[index + 1].value as number;
                    // 替换ctFunc的最后一个字符串
                    let name: string = this.funcBuilder.abcFunc().name.replace(/([^\.]+)$/g, shortName);
                    let func: MirFunc = this.funcBuilder.defFuncByName(name, currentIndex);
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
        }
        return new MirObject(properties);
    }
}