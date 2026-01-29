import { MirBin, MirMeta, MirNum, MirStmt, MirUni } from "../../../model/mir/Mir";
import { MirFunc } from "../../../model/mir/MirFunc";
import { MirBinOp, MirUniOp } from "../../../model/mir/MirOp";
import { DebugAsserts } from "../../../utils/DebugAsserts";
import { MirFuncPass, MirFuncCtx } from "../FuncPass";
import { MirCondSet } from "./FindAllConds";

export class SimplifyCond implements MirFuncPass<MirCondSet> {
    get name(): string {
        return "simplify condition";
    }

    run(t: MirFunc, condSet: MirCondSet): void {
        for (let mirCond of condSet.mirConds) {
            let cond = mirCond.cond();
            let simplified = this.simplifyStmt(cond);

            if (simplified !== cond) {
                mirCond.replaceUse(0, simplified); // Replace the condition in the MirCond
                if (cond.hasNoUser()) {
                    cond.delete(true); // Remove the original condition if it has no users
                }
            }
        }

    }

    /**
     * Recursively simplifies a statement.
     * If simplification occurs resulting in a *different* statement object,
     * this function ensures all original users of `stmt` are updated to use the new `result`.
     * @param stmt The statement to simplify.
     * @returns The simplified statement (might be the same object or a new one).
     */
    private simplifyStmt(stmt: MirStmt): MirStmt {
        // Base case: If not a Bin or Uni expression, cannot simplify further here.
        if (!(stmt instanceof MirBin || stmt instanceof MirUni)) {
            return stmt;
        }

        let simplifiedStmt: MirStmt = stmt; // Start with the current statement

        if (stmt instanceof MirBin) {
            let left = stmt.left();
            let simplifiedLeft = this.simplifyStmt(left);
            if (simplifiedLeft !== left) {
                stmt.replaceUse(0, simplifiedLeft); // Replace left operand
                if (left.hasNoUser()) {
                    left.delete(true); // Remove the original condition if it has no users
                }
            }
            let right = stmt.right();
            let simplifiedRight = this.simplifyStmt(right);
            if (simplifiedRight !== right) {
                stmt.replaceUse(1, simplifiedRight); // Replace right operand
                if (right.hasNoUser()) {
                    right.delete(true); // Remove the original condition if it has no users
                }
            }
            // Now try to simplify the binary expression itself.
            simplifiedStmt = this.simplifyBinExpr(stmt);

        } else if (stmt instanceof MirUni) {
            let rand = stmt.rand();
            let simplifiedRand = this.simplifyStmt(rand);
            if (simplifiedRand !== rand) {
                stmt.replaceUse(0, simplifiedRand); // Replace the operand
                if (rand.hasNoUser()) {
                    rand.delete(true); // Remove the original condition if it has no users
                }
            }

            // Now try to simplify the unary expression itself.
            simplifiedStmt = this.simplifyUniExpr(stmt);
        }
        return simplifiedStmt; // Return the final simplified statement
    }


    private isBool(stmt: MirStmt): boolean {
        return stmt === MirMeta.FALSE || stmt === MirMeta.TRUE || this.isZero(stmt);
    }

    private isZero(stmt: MirStmt): boolean {
        // Check if the statement represents the constant 0
        return stmt instanceof MirNum && stmt.value === 0;
    }

    private isTruthy(stmt: MirStmt): boolean {
        // In many contexts, non-zero/non-false is truthy.
        // For strict boolean logic simplification, only check TRUE.
        // Adjust this if 0 is the only falsy value and others are truthy.
        return stmt === MirMeta.TRUE;
    }

    private isFalsy(stmt: MirStmt): boolean {
        return stmt === MirMeta.FALSE || this.isZero(stmt);
    }

    /**
     * Simplifies a binary expression whose operands are already simplified.
     * Returns the simplified statement (might be the original stmt, an operand, a constant, or a new statement).
     * Does NOT handle replacing uses of the input stmt.
     */
    private simplifyBinExpr(stmt: MirBin): MirStmt {
        const op = stmt.op();
        const left = stmt.left();
        const right = stmt.right();

        // Constant folding for boolean/zero constants
        if (this.isBool(left) && this.isBool(right)) {
            const leftTruthy = this.isTruthy(left);
            const rightTruthy = this.isTruthy(right);
            switch (op) {
                case MirBinOp.Eq: return (leftTruthy === rightTruthy) ? MirMeta.TRUE : MirMeta.FALSE;
                case MirBinOp.NotEq: return (leftTruthy !== rightTruthy) ? MirMeta.TRUE : MirMeta.FALSE;
                case MirBinOp.And: return (leftTruthy && rightTruthy) ? MirMeta.TRUE : MirMeta.FALSE;
                case MirBinOp.Or: return (leftTruthy || rightTruthy) ? MirMeta.TRUE : MirMeta.FALSE;
                // Add other boolean operations if necessary (e.g., Less, Greater for numeric bools)
                // no default
            }
        }

        // Identity and annihilation rules for logical operators
        if (op === MirBinOp.And) {
            if (this.isTruthy(right)) return left; // x && true => x
            if (this.isTruthy(left)) return right; // true && x => x
            if (this.isFalsy(right)) return MirMeta.FALSE; // x && false => false (or the specific falsy value like 0 if needed)
            if (this.isFalsy(left)) return MirMeta.FALSE; // false && x => false
        }

        if (op === MirBinOp.Or) {
            if (this.isFalsy(right)) return left; // x || false => x
            if (this.isFalsy(left)) return right; // false || x => x
            if (this.isTruthy(right)) return MirMeta.TRUE; // x || true => true
            if (this.isTruthy(left)) return MirMeta.TRUE; // true || x => true
        }

        // Simplification with comparisons to boolean/zero constants
        if (op === MirBinOp.Eq) {
            if (this.isBool(right)) {
                // x === true => x (assuming x is boolean context)
                // x === false => !x (assuming x is boolean context)
                // x === 0 => !x (assuming x is numeric/boolean context where 0 is false)
                if (this.isTruthy(right)) return left;
                if (this.isFalsy(right)) return new MirUni(MirUniOp.Not, left); // Create new !x
            }
            if (this.isBool(left)) { // Symmetric case
                if (this.isTruthy(left)) return right;
                if (this.isFalsy(left)) return new MirUni(MirUniOp.Not, right);
            }
            if (left === right) return MirMeta.TRUE; // x === x => true
        }

        if (op === MirBinOp.NotEq) {
            if (this.isBool(right)) {
                // x !== true => !x
                // x !== false => x
                // x !== 0 => x
                if (this.isTruthy(right)) return new MirUni(MirUniOp.Not, left);
                if (this.isFalsy(right)) return left;
            }
            if (this.isBool(left)) { // Symmetric case
                if (this.isTruthy(left)) return new MirUni(MirUniOp.Not, right);
                if (this.isFalsy(left)) return right;
            }
            if (left === right) return MirMeta.FALSE; // x !== x => false
        }

        // If no simplification rule applied, return the original statement object
        return stmt;
    }

    /**
    * Simplifies a unary expression whose operand is already simplified.
    * Returns the simplified statement (might be the original stmt, the operand, a constant, or a new statement).
    * Does NOT handle replacing uses of the input stmt.
    */
    private simplifyUniExpr(stmt: MirUni): MirStmt {
        const op = stmt.op();
        const operand = stmt.rand();

        if (op === MirUniOp.Not) {
            // Constant folding: !true => false, !false => true, !0 => true
            if (this.isBool(operand)) {
                return this.isTruthy(operand) ? MirMeta.FALSE : MirMeta.TRUE;
            }

            // Double negation: !!x => x
            if (operand instanceof MirUni && operand.op() === MirUniOp.Not) {
                return operand.rand(); // Return the inner operand
            }

            // Negation of comparisons: !(x === y) => x !== y, etc.
            if (operand instanceof MirBin) {
                const left = operand.left();
                const right = operand.right();
                switch (operand.op()) {
                    case MirBinOp.Eq: return new MirBin(MirBinOp.NotEq, left, right);
                    case MirBinOp.StrictEq: return new MirBin(MirBinOp.StrictNotEq, left, right);
                    case MirBinOp.NotEq: return new MirBin(MirBinOp.Eq, left, right);
                    case MirBinOp.StrictNotEq: return new MirBin(MirBinOp.StrictEq, left, right);
                    case MirBinOp.Less: return new MirBin(MirBinOp.GreaterEq, left, right);
                    case MirBinOp.LessEq: return new MirBin(MirBinOp.Greater, left, right);
                    case MirBinOp.Greater: return new MirBin(MirBinOp.LessEq, left, right);
                    case MirBinOp.GreaterEq: return new MirBin(MirBinOp.Less, left, right);
                    // De Morgan's laws (optional, can sometimes increase complexity)
                    // case MirBinOp.And:
                    //     // !(a && b) => !a || !b
                    //     // Be careful: recursive simplification might be needed for !a and !b
                    //     return new MirBin(MirBinOp.Or, new MirUni(MirUniOp.Not, left), new MirUni(MirUniOp.Not, right));
                    // case MirBinOp.Or:
                    //      // !(a || b) => !a && !b
                    //     return new MirBin(MirBinOp.And, new MirUni(MirUniOp.Not, left), new MirUni(MirUniOp.Not, right));
                    // no default
                }
            }
        }

        // If no simplification rule applied, return the original statement object
        return stmt;
    }

    pipe(obj: MirFunc, ctx: MirFuncCtx): void {
        let condSet = ctx.args.get(MirCondSet);
        if (!condSet) {
            DebugAsserts.assert(false, `must have mircond set ctx parameter`);
            return;
        }
        this.run(obj, condSet);
    }
}