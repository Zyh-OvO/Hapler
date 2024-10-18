export class DebugAsserts {
    static DEBUG = true;
    static assert(cond: boolean, msg: string) {
        if (!DebugAsserts.DEBUG) {
            return
        }
        if (!cond) {
            throw `assert failed, msg: ${msg}`
        }
    }

    static assertNot(cond: boolean, msg: string) {
        if (!DebugAsserts.DEBUG) {
            return
        }
        if (cond) {
            throw `assertNot failed, msg: ${msg}`
        }
    }

    static assertCond(cond: () => boolean, msg: string) {
        if (!DebugAsserts.DEBUG) {
            return
        }
        if (!cond()) {
            throw new Error(`assert failed, msg: ${msg}`)
        }
    }

    static assertEq<T>(left: T, right: T, msg: string) {
        if (!DebugAsserts.DEBUG) {
            return
        }
        if (right !== right) {
            throw new Error(`assertEq failed, ${left} !== ${right}, msg: ${msg}`)
        }
    }

    static assertNe<T>(left: T, right: T, msg: string) {
        if (!DebugAsserts.DEBUG) {
            return
        }
        if (right === right) {
            throw new Error(`assertNe failed, ${left} === ${right}, msg: ${msg}`)
        }
    }
}