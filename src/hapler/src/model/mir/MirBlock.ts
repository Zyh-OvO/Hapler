import { Block } from "../../core/CFG";
import { LinkList, ReadOnlyList } from "../../core/Link";
import { Asserts } from "../../utils/Asserts";
import { DebugAsserts } from "../../utils/DebugAsserts";
import { MirStmt } from "./Mir";

export class MirBlock implements Block {
    private label_: string;
    private stmts_: LinkList<MirStmt>;
    private prevs_: MirBlock[];
    private nexts_: MirBlock[];

    constructor(label: string) {
        this.label_ = label;
        this.stmts_ = new LinkList();
        this.prevs_ = [];
        this.nexts_ = [];
    }

    get label(): string {
        return this.label_;
    }

    get prevs(): Block[] {
        return this.prevs_;
    }
    set prevs(prevs: Block[]) {
        this.prevs_ = prevs as MirBlock[];
    }

    get nexts(): Block[] {
        return this.nexts_;
    }
    set nexts(nexts: Block[]) {
        this.nexts_ = nexts as MirBlock[];
    }

    link(to: Block): void {
        Asserts.assert(to instanceof MirBlock, "to is not an ArkBlock");
        this.nexts.push(to);
        to.prevs.push(this);
    }

    stmts(): ReadOnlyList<MirStmt> {
        return this.stmts_
    }

    push(stmt: MirStmt): MirStmt {
        stmt.block = this;
        this.stmts_.append(stmt);
        return stmt;
    }

    contains(stmt: MirStmt): boolean {
        return this.stmts_.contains(stmt);
    }

    replaceStmt(from: MirStmt, to: MirStmt) {
        DebugAsserts.assert(this.stmts_.contains(from), "The statement to be replaced must exist in the block.");
        from.block = undefined;
        to.block = this;
        this.stmts_.replace(from, to);
    }

    insertBefore(beforeStmt: MirStmt, newStmt: MirStmt) {
        DebugAsserts.assert(this.stmts_.contains(beforeStmt), "The old statement must exist in the block.");
        newStmt.block = this;
        this.stmts_.insertBefore(beforeStmt, newStmt);
    }

    insertAfter(afterStmt: MirStmt, newStmt: MirStmt) {
        DebugAsserts.assert(this.stmts_.contains(afterStmt), "The old statement must exist in the block.");
        newStmt.block = this;
        this.stmts_.insertAfter(afterStmt, newStmt);
    }

    last(): MirStmt | undefined {
        return this.stmts_.header()?.prev as MirStmt;
    }

    detach(stmt: MirStmt) {
        this.stmts_.remove(stmt);
        stmt.block = undefined;
    }

    remove(stmt: MirStmt) {
        this.stmts_.remove(stmt);
        stmt.remove();
        stmt.block = undefined;
    }

    removeRec(stmt: MirStmt) {
        this.stmts_.remove(stmt);
        stmt.remove();
        stmt.block = undefined;
    }
}