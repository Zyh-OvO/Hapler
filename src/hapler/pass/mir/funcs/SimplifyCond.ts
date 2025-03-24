import { MirBin, MirCond, MirMeta, MirNum, MirStmt, MirUni } from "../../../model/mir/Mir";
import { MirFunc } from "../../../model/mir/MirFunc";
import { MirBinOp, MirUniOp } from "../../../model/mir/MirOp";
import { MirFuncPass, MirFuncPassCtx } from "../FuncPass";


export class SimplifyCond implements MirFuncPass {
    get name(): string {
        return "simplify condition";
    }

    run(t: MirFunc, ctx: MirFuncPassCtx): void {
        let conds: MirCond[] = [];

        for (let block of t.blocks) {
            let lastStmt = block.last();
            if (lastStmt instanceof MirCond) {
                conds.push(lastStmt);
            }
        }

        for (let mirCond of conds) {
            let cond = mirCond.cond();
            let simplified = this.simplifyStmt(cond);

            if (simplified !== cond) {
                mirCond.replaceUse(0, simplified);
            }
        }

    }

    private simplifyStmt(stmt: MirStmt): MirStmt {
        // 首先递归简化子表达式
        if (stmt instanceof MirBin) {
            const left = this.simplifyStmt(stmt.left());
            const right = this.simplifyStmt(stmt.right());
            stmt.replaceUse(0, left);
            stmt.replaceUse(1, right);

            return this.simplifyBinStmt(stmt);
        } else if (stmt instanceof MirUni) {
            const operand = this.simplifyStmt(stmt.rand());
            stmt.replaceUse(0, operand);

            return this.simplifyUniExpr(stmt);
        }

        // 基本表达式(常量、变量引用等)无需简化
        return stmt;
    }

    private isBool(stmt: MirStmt): boolean {
        return stmt === MirMeta.FALSE || stmt === MirMeta.TRUE || this.isZero(stmt);
    }

    private isZero(stmt: MirStmt): boolean {
        // Check if the statement represents the constant 0
        return stmt instanceof MirNum && stmt.value === 0;
    }

    private isTruthy(stmt: MirStmt): boolean {
        return stmt === MirMeta.TRUE;
    }

    private isFalsy(stmt: MirStmt): boolean {
        return stmt === MirMeta.FALSE || this.isZero(stmt);
    }

    private simplifyBinStmt(stmt: MirBin): MirStmt {
        const op = stmt.op();
        const left = stmt.left();
        const right = stmt.right();

        // 处理布尔常量和0常量
        if (this.isBool(left) && this.isBool(right)) {
            // 常量折叠 - 考虑0作为falsy值
            if (op === MirBinOp.Eq) {
                return (this.isTruthy(left) === this.isTruthy(right)) ? MirMeta.TRUE : MirMeta.FALSE;
            } else if (op === MirBinOp.NotEq) {
                return (this.isTruthy(left) !== this.isTruthy(right)) ? MirMeta.TRUE : MirMeta.FALSE;
            } else if (op === MirBinOp.And) {
                return (this.isTruthy(left) && this.isTruthy(right)) ? MirMeta.TRUE : MirMeta.FALSE;
            } else if (op === MirBinOp.Or) {
                return (this.isTruthy(left) || this.isTruthy(right)) ? MirMeta.TRUE : MirMeta.FALSE;
            }
        }

        // 逻辑运算简化
        if (op === MirBinOp.And) {
            // x && true => x
            if (this.isTruthy(right)) {
                return left;
            }
            // true && x => x
            if (this.isTruthy(left)) {
                return right;
            }
            // x && false => false
            if (this.isFalsy(right)) {
                return MirMeta.FALSE;
            }
            // false && x => false
            if (this.isFalsy(left)) {
                return MirMeta.FALSE;
            }
        }

        if (op === MirBinOp.Or) {
            // x || false => x
            if (this.isFalsy(right)) {
                return left;
            }
            // false || x => x
            if (this.isFalsy(left)) {
                return right;
            }
            // x || true => true
            if (this.isTruthy(right)) {
                return MirMeta.TRUE;
            }
            // true || x => true
            if (this.isTruthy(left)) {
                return MirMeta.TRUE;
            }
        }

        // 处理 x == true => x, x == false => !x, x == 0 => !x
        if (op === MirBinOp.Eq) {
            if (this.isBool(right)) {
                if (this.isTruthy(right)) {
                    return left;
                } else if (this.isFalsy(right)) {
                    return new MirUni(MirUniOp.Not, left);
                }
            }

            if (this.isBool(left)) {
                if (this.isTruthy(left)) {
                    return right;
                } else if (this.isFalsy(left)) {
                    return new MirUni(MirUniOp.Not, right);
                }
            }
        }

        // x != true => !x, x != false => x, x != 0 => x
        if (op === MirBinOp.NotEq) {
            if (this.isBool(right)) {
                if (this.isTruthy(right)) {
                    return new MirUni(MirUniOp.Not, left);
                } else if (this.isFalsy(right)) {
                    return left;
                }
            }

            if (this.isBool(left)) {
                if (this.isTruthy(left)) {
                    return new MirUni(MirUniOp.Not, right);
                } else if (this.isFalsy(left)) {
                    return right;
                }
            }
        }

        return stmt;
    }

    private simplifyUniExpr(stmt: MirUni): MirStmt {
        const op = stmt.op();
        const operand = stmt.rand();

        if (op === MirUniOp.Not) {
            // 处理 !true => false, !false => true, !0 => true
            if (this.isBool(operand)) {
                if (this.isTruthy(operand)) {
                    return MirMeta.FALSE;
                } else if (this.isFalsy(operand)) {
                    return MirMeta.TRUE;
                }
            }

            // 处理双重否定 !!x => x
            if (operand instanceof MirUni && operand.op() === MirUniOp.Not) {
                return operand.rand();
            }

            // 处理 !(x == y) => x != y
            if (operand instanceof MirBin && operand.op() === MirBinOp.Eq) {
                return new MirBin(MirBinOp.NotEq, operand.left(), operand.right());
            }

            // 处理 !(x != y) => x == y
            if (operand instanceof MirBin && operand.op() === MirBinOp.NotEq) {
                return new MirBin(MirBinOp.Eq, operand.left(), operand.right());
            }

            // 处理 !(x < y) => x >= y
            if (operand instanceof MirBin && operand.op() === MirBinOp.Less) {
                return new MirBin(MirBinOp.GreaterEq, operand.left(), operand.right());
            }

            // 处理 !(x <= y) => x > y
            if (operand instanceof MirBin && operand.op() === MirBinOp.Less) {
                return new MirBin(MirBinOp.Greater, operand.left(), operand.right());
            }

            // 处理 !(x > y) => x <= y
            if (operand instanceof MirBin && operand.op() === MirBinOp.Greater) {
                return new MirBin(MirBinOp.LessEq, operand.left(), operand.right());
            }

            // 处理 !(x >= y) => x < y
            if (operand instanceof MirBin && operand.op() === MirBinOp.GreaterEq) {
                return new MirBin(MirBinOp.Less, operand.left(), operand.right());
            }

            // 使用德摩根律 !(a && b) => !a || !b
            if (operand instanceof MirBin && operand.op() === MirBinOp.And) {
                const notLeft = new MirUni(MirUniOp.Not, operand.left());
                const notRight = new MirUni(MirUniOp.Not, operand.right());
                return new MirBin(MirBinOp.Or, notLeft, notRight);
            }

            // 使用德摩根律 !(a || b) => !a && !b
            if (operand instanceof MirBin && operand.op() === MirBinOp.Or) {
                const notLeft = new MirUni(MirUniOp.Not, operand.left());
                const notRight = new MirUni(MirUniOp.Not, operand.right());
                return new MirBin(MirBinOp.And, notLeft, notRight);
            }
        }

        return stmt;
    }
}