import { MirLexVar } from "../../model/mir/Mir";
import { MirFunc } from "../../model/mir/MirFunc";
import { DebugAsserts } from "../../utils/DebugAsserts";

export class LexEnv {
    private func_: MirFunc;// define func
    private upper_: number;// upper lex env index
    private slots: MirLexVar[];
    constructor(func: MirFunc, upper: number, num: number, id: number) {
        this.func_ = func;
        this.upper_ = upper;
        this.slots = [];
        for (let i = 0; i < num; i++) {
            this.slots.push(new MirLexVar(`lex${id + i}`, func));
        }
    }

    getSlot(slot: number): MirLexVar {
        DebugAsserts.assert(this.slots[slot] != undefined, `slot ${slot} is undefined`);
        return this.slots[slot];
    }

    get upper(): number {
        return this.upper_;
    }

    get func(): MirFunc {
        return this.func_;
    }
}

export class UnderflowLexEnv extends LexEnv {
    level: number;

    constructor(level: number) {
        super(new MirFunc("", -1), 0, 0, 0);
        this.level = level;
    }

    getSlot(slot: number): MirLexVar {
        return new MirLexVar(`$u$${this.level}$${slot}`, this.func);
    }
}

export class LexStack {
    private varCounter: number = 0;
    private stack: LexEnv[];
    private top: number;

    constructor() {
        this.stack = [];
        this.top = -1;
    }

    addEnv(func: MirFunc, num: number) {
        const upper = this.top;
        const env = new LexEnv(func, upper, num, this.varCounter);
        this.stack.push(env);
        func.addLexEnv(env);
        this.varCounter += num;
        this.top = this.stack.length - 1;
    }

    popEnv() {
        this.top = this.stack[this.top].upper;
    }

    currentTop(): number {
        return this.top;
    }

    resetTop(top: number) {
        this.top = top;
    }

    getTop(level: number): LexEnv {
        // let topEnv = this.stack[this.stack.length - 1];
        if (this.top < 0) {
            // todo: logger
            return new UnderflowLexEnv(level);
        }

        let topEnv = this.stack[this.top];
        let index = this.top;

        while (level > 0) {
            if (index == 0) {
                // todo: logger
                return new UnderflowLexEnv(level);
            }
            level--;
            index = topEnv.upper;
            topEnv = this.stack[index];
        }
        return topEnv;
    }
}