import { time } from "console";
import { Unit } from "../../core/Unit";
import { MirLexVar } from "../../mir/Mir";
import { DebugAsserts } from "../../utils/DebugAsserts";

export class LexEnv {
    func: number;// define func
    upper: number;// upper lex env index
    slots: Unit[];
    constructor(func: number, upper: number, num: number, id: number) {
        this.func = func;
        this.upper = upper;
        this.slots = [];
        for (let i = 0; i < num; i++) {
            this.slots.push(new MirLexVar(`${id + i}`));
        }
    }

    getSlot(slot: number): Unit {
        DebugAsserts.assert(this.slots[slot] != undefined, `slot ${slot} is undefined`);
        return this.slots[slot]
    }
}

export class UnderflowLexEnv extends LexEnv {
    level:number;
    constructor(level:number) {
        super(0, 0, 0, 0);
        this.level = level;
    }
    getSlot(slot: number): Unit {
        return new MirLexVar(`$u$${this.level}$${slot}`);
    }
}

export class LexStack {
    counter: number = 0;
    stack: LexEnv[];
    constructor() {
        this.stack = [];
    }
    addEnv(func: number, num: number) {
        let upper = this.stack.length - 1;
        this.stack.push(new LexEnv(func, upper, num, this.counter));
        this.counter += num;
    }

    getTop(level: number): LexEnv {
        let top = this.stack[this.stack.length - 1];
        // top.index in stack
        let index = this.stack.length - 1;
        if (index < 0) {
            // todo: logger
            return new UnderflowLexEnv(level);
        }
        while (level > 0) {
            if (index == 0) {
                // todo: logger
                return new UnderflowLexEnv(level);
            }
            level--;
            top = this.stack[top.upper];
            index = top.upper;
        }
        return top;
    }
}