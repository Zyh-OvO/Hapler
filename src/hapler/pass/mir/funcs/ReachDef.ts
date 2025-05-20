import { BlockRegs, BuildBlockResult } from "../../../builder/mir/Abc2Mir";
import { MirFunc } from "../../../model/mir/MirFunc";
import { MirPhi, MirReg, MirStmt, MirVar } from "../../../model/mir/Mir";
import { MirFuncArg, MirFuncPass, MirFuncPassCtx } from "../FuncPass";
import { DebugAsserts } from "../../../utils/DebugAsserts";
import { PhiSet } from "./PhiElimination";
import Logger, { LOG_MODULE_TYPE } from '../../../utils/logger';
import { MirBlock } from "../../../model/mir/MirBlock";

const logger = Logger.getLogger(LOG_MODULE_TYPE.ABC2ARKIR, 'ReachDef');

export class ReachDefArg implements MirFuncArg {
    private blockReg_: BuildBlockResult[];

    constructor() {
        this.blockReg_ = [];
    }

    addBlockReg(buildBlock: BuildBlockResult) {
        this.blockReg_.push(buildBlock);
    }

    get blockReg(): BuildBlockResult[] {
        return this.blockReg_;
    }
}

export class ReachDef implements MirFuncPass {
    get name(): string {
        return "Reach definition analysis";
    }

    run(t: MirFunc, ctx: MirFuncPassCtx): void {
        let blockRegArg = ctx.args.take(ReachDefArg);
        if (!blockRegArg) {
            DebugAsserts.assert(false, `must have blockReg ctx parameter`);
            return;
        }

        let blockRegs: BlockRegs[] = [];
        for (let buildBlock of blockRegArg.blockReg) {
            blockRegs.push(buildBlock.regs);
        }

        let regCount = blockRegArg.blockReg[0].regs.getLength();

        let inDefs: Map<MirBlock, Array<Map<string, [MirStmt, MirBlock]>>> = new Map();
        let outDefs: Map<MirBlock, Array<Map<string, [MirStmt, MirBlock]>>> = new Map();

        let gens: Map<MirBlock, Array<boolean>> = new Map();
        // let kills: Map<Block, Array<boolean>> = new Map();

        blockRegs.forEach(blockReg => {
            let defs = blockReg.defs;
            inDefs.set(blockReg.block, Array.from({ length: regCount }, () => new Map()));
            let outDefsArr: Array<Map<string, [MirStmt, MirBlock]>> = Array.from({ length: regCount }, () => new Map());
            for (let regIndex = 0; regIndex < regCount; regIndex++) {
                if (defs[regIndex]) {
                    outDefsArr[regIndex].set(this.defKey(defs[regIndex], blockReg.block), [defs[regIndex], blockReg.block]);
                }
            }
            outDefs.set(blockReg.block, outDefsArr);

            let gen = new Array(regCount).fill(false);
            for (let i = 0; i < regCount; i++) {
                if (defs[i]) {
                    gen[i] = true;
                }
            }
            gens.set(blockReg.block, gen);
        });

        let changed = true;
        while (changed) {
            changed = false;
            blockRegs.forEach(blockReg => {
                // 计算 in[block] 为每个前驱的 out[pred] 的并集
                for (let regIndex = 0; regIndex < regCount; regIndex++) {
                    let in_ = new Map<string, [MirStmt, MirBlock]>();
                    blockReg.prevs.forEach((pred: BlockRegs) => {
                        let regOutDef = outDefs.get(pred.block)![regIndex];
                        regOutDef.forEach((value, key) => {
                            in_.set(key, value);
                        });
                    });

                    if (!this.mapEquals(inDefs.get(blockReg.block)![regIndex], in_)) {
                        changed = true;
                        inDefs.get(blockReg.block)![regIndex] = in_;
                    }

                    // out[block] = (in[block] - kill) ∪ gen
                    if (!gens.get(blockReg.block)![regIndex]) {
                        outDefs.get(blockReg.block)![regIndex] = in_;
                    }
                }
            });
        }

        let phiSet: PhiSet = new PhiSet();
        let reg2stmt = new Map<MirStmt, MirStmt>();
        let defs2phi = new Map<string, MirPhi>();

        blockRegs.forEach(blockReg => {
            for (let regIndex = 0; regIndex < regCount; regIndex++) {
                let reg = blockReg.uses[regIndex];
                if (reg) {
                    DebugAsserts.assert(reg instanceof MirReg, "reg must be MirReg");
                    let regInDefMap = inDefs.get(blockReg.block)![regIndex];
                    let regInArr = Array.from(regInDefMap.values()).map(([stmt, blk]) => reg2stmt.has(stmt) ? [reg2stmt.get(stmt)!, blk] : [stmt, blk]);
                    let newRegInDefMap = new Map<string, [MirStmt, MirBlock]>();
                    for (let [stmt, blk] of regInArr) {
                        let key = this.defKey(stmt as MirStmt, blk as MirBlock);
                        newRegInDefMap.set(key, [stmt as MirStmt, blk as MirBlock]);
                    }
                    regInDefMap = newRegInDefMap;
                    if (regInDefMap.size == 0) {
                        logger.info(`reg ${reg.id()} no use`);
                        blockReg.block.detach(reg);
                    }
                    else if (regInDefMap.size == 1) {
                        let [valStmt, _] = Array.from(regInDefMap.values())[0];
                        valStmt = valStmt as MirStmt;
                        logger.info(`reg ${reg.id()} replace to value ${valStmt.id()}`);
                        reg.replaceUsers(valStmt);
                        reg2stmt.set(reg, valStmt);
                        blockReg.block.remove(reg);
                    }
                    else {
                        if (reg.cmpUserNum(0).eq()) {
                            logger.info(`reg ${reg.id()} no use, skipping phi creation`);
                            blockReg.block.remove(reg);
                            continue;
                        }

                        let keyUnion = this.serializeKeyArr(Array.from(regInDefMap.keys()));
                        let phiNode = defs2phi.get(keyUnion);
                        if (!phiNode) {
                            phiNode = new MirPhi(Array.from(regInDefMap.values()).map(([stmt, blk]) => [stmt as MirStmt, t.labelOf((blk as MirBlock).label)!]));
                            defs2phi.set(keyUnion, phiNode);
                        }

                        logger.info(`reg ${reg.id()} replace to phi ${phiNode.id()}`);
                        reg.replaceUsers(phiNode);
                        blockReg.block.remove(reg);
                        phiSet.addPhi(phiNode);
                        reg2stmt.set(reg, phiNode);
                    }
                }
            }
        });

        ctx.args.set(PhiSet, phiSet);
    }

    private mapEquals(setA: Map<string, [MirStmt, MirBlock]>, setB: Map<string, [MirStmt, MirBlock]>): boolean {
        if (setA.size !== setB.size) return false;
        for (const [key, valueA] of setA) {
            const valueB = setB.get(key);
            if (!valueB || valueA[0] !== valueB[0] || valueA[1] !== valueB[1]) {
                return false;
            }
        }
        return true;
    }

    private defKey(stmt: MirStmt, block: MirBlock): string {
        return `${stmt.id()}@${block.label}`;
    }

    private serializeKeyArr(keys: string[]): string {
        return keys.sort().join('|');  // 顺序保证一致性
    }
}