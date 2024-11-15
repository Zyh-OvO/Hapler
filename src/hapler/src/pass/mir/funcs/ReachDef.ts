import { BlockRegs, BuildBlock } from "../../../builder/mir/Abc2Mir";
import { Block } from "../../../core/CFG";
import { Config, Pass } from "../../../core/Pass";
import { MirFunc } from "../../../model/mir/MirFunc";
import { MirPhi, MirReg, MirStmt, MirVar } from "../../../model/mir/Mir";
import { MirFuncArg, MirFuncPass, MirFuncPassMgr } from "../FuncPass";
import { DebugAsserts } from "../../../utils/DebugAsserts";
import { PhiSet } from "./PhiElimination";
import Logger, { LOG_MODULE_TYPE } from '../../../utils/logger';

const logger = Logger.getLogger(LOG_MODULE_TYPE.ABC2ARKIR, 'ReachDef');

export class ReachDefArg implements MirFuncArg {
    private blockReg_: BuildBlock[];

    constructor() {
        this.blockReg_ = [];
    }

    addBlockReg(buildBlock: BuildBlock) {
        this.blockReg_.push(buildBlock);
    }

    get blockReg(): BuildBlock[] {
        return this.blockReg_;
    }
}

export class ReachDef implements MirFuncPass {
    get name(): string {
        return "detach local used stmts";
    }

    run(t: MirFunc, ctx: MirFuncPassMgr): void {
        let blockRegArr = ctx.args.take(ReachDefArg);
        if (!blockRegArr) {
            DebugAsserts.assert(false, `must have blockReg ctx parameter`);
            return;
        }
        let blockRegMap: Map<Block, BlockRegs> = new Map();
        for (let buildBlock of blockRegArr.blockReg) {
            blockRegMap.set(buildBlock.block, buildBlock.regs);
        }
        let length = blockRegArr.blockReg[0].regs.getLength();

        let inDefs: Map<Block, Array<Set<MirStmt>>> = new Map();
        let outDefs: Map<Block, Array<Set<MirStmt>>> = new Map();

        let gens: Map<Block, Array<boolean>> = new Map();
        let kills: Map<Block, Array<boolean>> = new Map();

        t.blocks.forEach(block => {
            let defs = blockRegMap.get(block)!.defs;
            inDefs.set(block, new Array(length).fill(new Set()));
            let arr = new Array(length);
            for (let regIndex = 0; regIndex < length; regIndex++) {
                arr[regIndex] = new Set();
                if (defs[regIndex]) {
                    arr[regIndex].add(defs[regIndex]);
                }
            }
            outDefs.set(block, arr);

            let gen = new Array(length).fill(false);
            let kill = new Array(length).fill(false);
            for (let i = 0; i < length; i++) {
                if (defs[i]) {
                    gen[i] = true;
                    kill[i] = true;
                }
            }
            gens.set(block, gen);
            kills.set(block, gen);
        });

        let changed = true;
        while (changed) {
            changed = false;
            t.blocks.forEach(block => {
                // 计算 in[block] 为每个前驱的 out[pred] 的并集
                for (let regIndex = 0; regIndex < length; regIndex++) {
                    let in_ = new Set<MirStmt>();
                    block.prevs.forEach((pred: Block) => {
                        let outDef = outDefs.get(pred)![regIndex];
                        for (const elem of outDef) {
                            in_.add(elem);
                        }
                    });

                    if (!this.setEquals(inDefs.get(block)![regIndex], in_)) {
                        changed = true;
                        inDefs.get(block)![regIndex] = in_;
                    }

                    // out[block] = (in[block] - kill) ∪ gen
                    if (!kills.get(block)![regIndex]) {
                        outDefs.get(block)![regIndex] = in_;
                    }
                }
            });
        }

        let phiSet: PhiSet = new PhiSet();
        let reg2phi = new Map<MirStmt, MirStmt>();
        t.blocks.forEach(block => {
            let blockReg = blockRegMap.get(block);
            for (let regIndex = 0; regIndex < length; regIndex++) {
                let reg = blockReg?.uses[regIndex];
                if (reg) {
                    DebugAsserts.assert(reg instanceof MirReg, "reg must be MirReg");
                    let set = inDefs.get(block)![regIndex];
                    let arr = Array.from(set).map((v) => reg2phi.has(v) ? reg2phi.get(v)! : v);
                    set = new Set(arr);
                    if (set.size == 1) {
                        let stmt = arr[0];
                        logger.info(`reg ${reg.id()} replace to value ${stmt.id()}`);
                        reg.replaceUsers(stmt);
                        reg2phi.set(reg, stmt);
                        block.detach(reg);
                    }
                    else if (set.size == 0) {
                        logger.info(`reg ${reg.id()} no use`);
                        block.detach(reg);
                    }
                    else {
                        let phiNode = new MirPhi(arr);
                        logger.info(`reg ${reg.id()} replace to phi ${phiNode.id()}`);
                        block.replace(reg, phiNode);
                        reg.replaceUsers(phiNode);
                        phiSet.addPhi(phiNode);
                        reg2phi.set(reg, phiNode);
                    }
                }
            }
        });

        ctx.args.set(PhiSet, phiSet);
    }

    setEquals(setA: Set<any>, setB: Set<any>): boolean {
        if (setA.size !== setB.size) return false;
        for (let val of setA) {
            if (!setB.has(val)) return false;
        }
        return true;
    }
}