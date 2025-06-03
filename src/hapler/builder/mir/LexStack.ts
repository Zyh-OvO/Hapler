import { MirLexVar, MirStmt } from "../../model/mir/Mir";
import { DebugAsserts } from "../../utils/DebugAsserts";
import { getCallStack } from "../../utils/utils";

export class LexEnv {
    func: number;// define func
    upper: number;// upper lex env index
    private slots: MirLexVar[];
    constructor(func: number, upper: number, num: number, id: number) {
        this.func = func;
        this.upper = upper;
        this.slots = [];
        for (let i = 0; i < num; i++) {
            this.slots.push(new MirLexVar(`lex${id + i}`));
        }
    }

    getSlot(slot: number): MirLexVar {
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
    getSlot(slot: number): MirLexVar {
        return new MirLexVar(`$u$${this.level}$${slot}`);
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
    
    addEnv(func: number, num: number) {
        let upper = this.top;
        this.stack.push(new LexEnv(func, upper, num, this.varCounter));
        this.varCounter += num;
        this.top = this.stack.length - 1;
    }

    popEnv() {
        this.top = this.stack[this.top].upper;
    }

    currentTop(): number{
        return this.top;
    }

    resetTop(top: number){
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