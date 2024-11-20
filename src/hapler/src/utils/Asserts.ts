export class Asserts {
    static assert(cond: boolean, msg: string) {
        if (!cond) {
            throw `assert failed, msg: ${msg}`
        }
    }

    static unreachable(msg: string):any {
        throw `unreachable, msg: ${msg}`
    }

    static todo(msg: string):any {
        throw `todo, msg: ${msg}`
    }

    static pass(msg: string) {
        console.log(`pass, msg: ${msg}`)
    }
}