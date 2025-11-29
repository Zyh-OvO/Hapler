import { AbcFunc } from '../../model/abc/AbcFunc';
import { Pass } from '../../core/Pass';
import { AbcBlock } from '../../model/abc/AbcBlock';

export class Order {
    rpo: AbcBlock[] = [];
}

export class CFGOrder implements Pass<AbcFunc> {
    // set lex update of every block
    get name(): string {
        return `set lex update of every block`;
    }

    run(func: AbcFunc): void {
        const visited = new Set<AbcBlock>();
        this.getRPO(func.body.entry, visited);
    }

    // reverse post order
    public getRPO(entry: AbcBlock, visited: Set<AbcBlock>): AbcBlock[] {
        const postOrder: AbcBlock[] = [];

        // use stack to do DFS
        const stack: Array<{ node: AbcBlock, visitedSuccessors: boolean }> = [];
        const nodeState = new Map<AbcBlock, boolean>();

        stack.push({ node: entry, visitedSuccessors: false });

        while (stack.length > 0) {
            const current = stack[stack.length - 1];

            if (!visited.has(current.node)) {
                visited.add(current.node);
            }

            if (!current.visitedSuccessors) {
                // 标记为已访问后继
                current.visitedSuccessors = true;
                nodeState.set(current.node, true);

                // 将后继节点逆序压栈（保证正序处理）
                for (let i = current.node.nexts.length - 1; i >= 0; i--) {
                    const successor = current.node.nexts[i];
                    if (!visited.has(successor)) {
                        stack.push({ node: successor, visitedSuccessors: false});
                    }
                }
            } else {
                // 所有后继已处理，弹出当前节点并加入后序列表
                stack.pop();
                postOrder.push(current.node);
            }
        }
        return postOrder;
    }
}