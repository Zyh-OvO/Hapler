import { ArkMethod } from "./ArkMethod";
import { DefUseChain } from "./base/DefUseChain";
import { Local } from "./base/Local";
import { BasicBlock } from "./BasicBlock";
import { Stmt } from "./base/Stmt";

/**
 * @category core/graph
 */
export class Cfg {
    private blocks: Set<BasicBlock> = new Set();
    private stmtToBlock: Map<Stmt, BasicBlock> = new Map();
    private startingStmt!: Stmt;

    private defUseChains: DefUseChain[] = [];
    private declaringMethod: ArkMethod = new ArkMethod();

    constructor() {

    }

    public getStmts(): Stmt[] {
        let stmts = new Array<Stmt>();
        for (const block of this.blocks) {
            stmts.push(...block.getStmts());
        }
        return stmts;
    }

    // TODO
    public insertBefore(beforeStmt: Stmt, newStmt: Stmt): void {
        const block = this.stmtToBlock.get(beforeStmt) as BasicBlock;
        // Simplify edition just for SSA
        block.addStmtToFirst(newStmt);
        this.stmtToBlock.set(newStmt, block);
    }

    // TODO: 添加block之间的边
    public addBlock(block: BasicBlock): void {
        this.blocks.add(block);

        for (const stmt of block.getStmts()) {
            this.stmtToBlock.set(stmt, block);
        }
    }


    public getBlocks(): Set<BasicBlock> {
        return this.blocks;
    }


    public getStartingBlock(): BasicBlock | undefined {
        return this.stmtToBlock.get(this.startingStmt);
    }

    public getStartingStmt(): Stmt {
        return this.startingStmt;
    }

    public setStartingStmt(newStartingStmt: Stmt): void {
        this.startingStmt = newStartingStmt;
    }

    public getDeclaringMethod(): ArkMethod {
        return this.declaringMethod;
    }

    public setDeclaringMethod(method: ArkMethod) {
        this.declaringMethod = method;
    }

    public getDefUseChains(): DefUseChain[] {
        return this.defUseChains;
    }

    // TODO: 整理成类似jimple的输出
    public toString(): string {
        return 'cfg';
    }
}