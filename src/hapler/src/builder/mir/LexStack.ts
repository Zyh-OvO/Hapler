import { Unit } from "../../core/Unit";

export class LexEnv {
    func: number;// define func
    upper: number;// upper lex env index
    slots: Unit[];
    constructor(func: number, upper: number, num: number) {
        this.func = func;
        this.upper = upper;
        this.slots = [];// init num MirLexVar
    }

    getSlot(slot: number): Unit {
        return this.slots[slot]
    }
}

export class LexStack {
    stack: LexEnv[];
    constructor() {
        this.stack = [];
    }
    addEnv(func: number, num: number) {
        let upper = this.stack.length - 1;
        this.stack.push(new LexEnv(func, upper, num));
    }

    getTop(level: number): LexEnv {
        let top = this.stack[this.stack.length - 1];
        while (level > 0) {
            level--;
            top = this.stack[top.upper];
        }
        return top;
    }
}