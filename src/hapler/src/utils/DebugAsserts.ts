export class DebugAsserts {
    static DEBUG = true;
    static assert(cond: boolean, msg: string) {
        if (!DebugAsserts.DEBUG) {
            return
        }
        if (!cond) {
            throw `assert faild, msg: ${msg}`
        }
    }

    static assertNot(cond: boolean, msg: string) {
        if (!DebugAsserts.DEBUG) {
            return
        }
        if (cond) {
            throw `assertNot faild, msg: ${msg}`
        }
    }

    static assertCond(cond: () => boolean, msg: string) {
        if (!DebugAsserts.DEBUG) {
            return
        }
        if (!cond()) {
            throw new Error(`assert faild, msg: ${msg}`)
        }
    }

    static assertEq<T>(left: T, right: T, msg: string) {
        if (!DebugAsserts.DEBUG) {
            return
        }
        if (right !== right) {
            throw new Error(`assertEq faild, ${left} !== ${right}, msg: ${msg}`)
        }
    }

    static assertNe<T>(left: T, right: T, msg: string) {
        if (!DebugAsserts.DEBUG) {
            return
        }
        if (right === right) {
            throw new Error(`assertNe faild, ${left} === ${right}, msg: ${msg}`)
        }
    }
}