import { AbcFunc } from '../../model/abc/AbcFunc';
import { Pass } from '../../core/Pass';
import { AbcBlock } from '../../model/abc/AbcBlock';
import Logger, { LOG_MODULE_TYPE } from '../../../utils/logger';
import { DebugAsserts } from '../../utils/DebugAsserts';
import { BasicCFG } from '../../common/BasicCFG';

const logger = Logger.getLogger(LOG_MODULE_TYPE.HAPLER, 'CFGOrder');

export class RPO {
    // rpo order
    order: AbcBlock[];
    // rpo prev info
    prevs: Map<AbcBlock, AbcBlock>;
    // try exception link
    traps: Map<AbcBlock, AbcBlock>;

    constructor(rpo: AbcBlock[], prevs: Map<AbcBlock, AbcBlock>, traps: Map<AbcBlock, AbcBlock>) {
        this.order = rpo;
        this.prevs = prevs;
        this.traps = traps;
    }
}

export class RPOSort implements Pass<AbcFunc, RPO> {
    // set lex update of every block
    get name(): string {
        return 'set lex update of every block';
    }

    rpo: RPO = new RPO([], new Map(), new Map());

    genCfg(func: AbcFunc): BasicCFG<AbcBlock> {
        const cfg = new BasicCFG(func.body.entry);
        for (let prev of func.blocks) {
            for (let next of prev.nexts) {
                cfg.link(prev, next);
            }
        }
        return cfg;
    }

    run(func: AbcFunc): RPO {
        const cfg = this.genCfg(func);
        const visited = new Set<AbcBlock>();
        for (let i = func.traps.length - 1; i >= 0; i--) {
            let trap = func.traps[i];
            let catchEntry = trap.catches[0];
            const ix = trap.tries.length > 1 ? 1 : 0;
            let tryEntry = trap.tries[ix];
            cfg.link(tryEntry, catchEntry);
            this.rpo.traps.set(tryEntry, catchEntry);
        }
        this.rpo.order.push(...this.getRPO(func.body.entry, cfg, visited));
        DebugAsserts.assert(this.rpo.order.length === func.blocks.length, `must eq visited ${this.rpo.order.length} blocks ${func.blocks.length}`);
        return this.rpo;
    }

    // rpoSort(func: AbcFunc): RPO {
    //     // todo: maybe one map is enough
    //     const visited = new Set<AbcBlock>();
    //     const prevs = new Map();
    //     // visited.add(func.body.exit);
    //     let rpo = this.getRPO(func.body.entry, visited);
    //     // prevs of exit is useless
    //     // prevs.set(func.body.exit, rpo[rpo.length - 1]);
    //
    //     for (let i = func.traps.length - 1; i >= 0; i--) {
    //         let trap = func.traps[i];
    //         rpo.push(...this.getRPO(trap.catches[0], visited));
    //     }
    //     // rpo.push(func.body.exit);
    //     DebugAsserts.assert(rpo.length === func.blocks.length, `must eq visited ${rpo.length} blocks ${func.blocks.length}`);
    //     // logger.info(`${rpo}`);
    //
    //     const levels = new Map<AbcBlock, number>();
    //     levels.set(func.body.entry, 0);
    //     const propagator = new Propagator(levels, prevs);
    //     propagator.run(rpo);
    //     let traps = new Map<AbcBlock, AbcBlock>();
    //     for (let i = func.traps.length - 1; i >= 0; i--) {
    //         let trap = func.traps[i];
    //         let catchEntry = trap.catches[0];
    //
    //         let lvl = trap.tries.map((v) => levels.get(v)!);
    //         const ix = lvl.length > 1 && lvl[1] !== undefined ? 1 : 0;
    //         let tryEntry = trap.tries[ix];
    //         if (!levels.has(catchEntry)) {
    //             logger.info(`${lvl}`);
    //             levels.set(catchEntry, lvl[ix]);
    //             propagator.run([catchEntry]);
    //         }
    //         prevs.set(catchEntry, tryEntry);
    //         traps.set(tryEntry, catchEntry);
    //     }
    //     if (levels.size !== func.blocks.length - 1) {
    //         let non = [];
    //         for (let block of rpo) {
    //             if (!levels.has(block)) {
    //                 non.push(block);
    //             }
    //         }
    //         logger.info(`${non}`);
    //     }
    //     // rpo.push(func.body.exit);
    //     // DebugAsserts.assert(levels.size === func.blocks.length - 1, `must eq levels ${levels.size} blocks ${func.blocks.length}`);
    //     return new RPO(rpo, prevs, traps);
    // }

    // reverse post order
    public getRPO(entry: AbcBlock, cfg: BasicCFG<AbcBlock>, visited: Set<AbcBlock>): AbcBlock[] {
        const postOrder: AbcBlock[] = [];
        // 使用栈进行 DFS
        const stack: Array<{ node: AbcBlock; visitedSuccessors: boolean }> = [];
        const nodeState = new Map<AbcBlock, boolean>();

        if (visited.has(entry)) {
            return postOrder;
        }
        stack.push({ node: entry, visitedSuccessors: false });
        visited.add(entry);

        while (stack.length > 0) {
            const current = stack[stack.length - 1];

            if (!current.visitedSuccessors) {
                // 标记为已访问后继
                current.visitedSuccessors = true;
                nodeState.set(current.node, true);
                // 将后继节点逆序压栈（保证正序处理）
                const nexts = cfg.nexts(current.node);
                for (let i = nexts.length - 1; i >= 0; i--) {
                    const successor = nexts[i];
                    DebugAsserts.assert(successor !== undefined, 'must defined');
                    if (!visited.has(successor)) {
                        stack.push({ node: successor, visitedSuccessors: false });
                        visited.add(successor);
                        this.rpo.prevs.set(successor, current.node);
                    }
                }
            } else {
                // 所有后继已处理，弹出当前节点并加入后序列表
                stack.pop();
                postOrder.push(current.node);
            }
        }
        postOrder.reverse();
        return postOrder;
    }
}

class Propagator {
    que: Array<AbcBlock> = [];
    backs: Set<AbcBlock> = new Set<AbcBlock>();
    levels: Map<AbcBlock, number>;
    prevs: Map<AbcBlock, AbcBlock>;

    constructor(levels: Map<AbcBlock, number>, prevs: Map<AbcBlock, AbcBlock>) {
        this.levels = levels;
        this.prevs = prevs;
    }

    run(blocks: Array<AbcBlock>) {
        this.que.push(...blocks);
        while (this.que.length > 0) {
            let elm = this.que.shift()!;
            // if (elm === this.exit) {
            //     continue;
            // }
            if (!this.levels.has(elm)) {
                // forward propagate
                let prev = this.prevs.get(elm);
                if (prev) {
                    let level = this.levels.get(prev);
                    if (level !== undefined) {
                        this.levels.set(elm, level + prev.update);
                    }
                }
            }
            let level = this.levels.get(elm);
            if (level !== undefined) {
                // backward propagate
                for (let prev of elm.prevs) {
                    if (!this.levels.has(prev)) {
                        this.levels.set(prev, level - prev.update);
                        if (!this.backs.has(elm)) {
                            this.backs.add(elm);
                            this.que.push(prev);
                        }
                    }
                }
                // forward propagate
                for (let next of elm.nexts) {
                    if (!this.levels.has(next)) {
                        this.que.push(next);
                    }
                }
            }
        }
    }
}