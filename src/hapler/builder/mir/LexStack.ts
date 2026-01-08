import { MirLexVar } from '../../model/mir/Mir';
import { MirFunc } from '../../model/mir/MirFunc';
import Logger, { LOG_MODULE_TYPE } from '../../../utils/logger';
import { DebugAsserts } from '../../utils/DebugAsserts';

const logger = Logger.getLogger(LOG_MODULE_TYPE.HAPLER, 'LexEnv');

export class LexEnv {
    private stack_: LexStack;
    private func_: MirFunc; // define func
    private upper_: number; // upper lex env index
    private slots: MirLexVar[];

    constructor(stack: LexStack, func: MirFunc, upper: number, num: number) {
        this.stack_ = stack;
        this.func_ = func;
        this.upper_ = upper;
        this.slots = [];
        const id = this.stack_.envCounter;
        for (let i = 0; i < num; i++) {
            this.slots.push(new MirLexVar(`$e${id + i}`, func));
        }
        this.stack_.envCounter += num;
    }

    getSlot(slot: number): MirLexVar {
        // DebugAsserts.assert(this.slots[slot] !== undefined, `slot ${slot} is undefined`);
        if (!this.slots[slot]) {
            logger.warn(`underflow slot ${slot} as ${this.stack_.envCounter}`);
            this.slots[slot] = new MirLexVar(`$e${this.stack_.envCounter}`, this.func_);
            this.stack_.envCounter++;
        }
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

    constructor(stack: LexStack, level: number) {
        super(stack, new MirFunc('', -1), 0, 0);
        this.level = level;
    }

    getSlot(slot: number): MirLexVar {
        return new MirLexVar(`$u$${this.level}$${slot}`, this.func);
    }
}

export class LexStack {
    envCounter: number = 0;
    private sendableEnv: LexEnv | undefined = undefined;
    private stack: LexEnv[];
    private top: number;

    constructor() {
        this.stack = [];
        this.top = -1;
    }

    addSendable(func: MirFunc, num: number) {
        const upper = this.top;
        const env = new LexEnv(this, func, upper, num);
        this.sendableEnv = env;
    }

    getSendableEnv(): LexEnv {
        return this.sendableEnv!;
    }

    addEnv(func: MirFunc, num: number) {
        const upper = this.top;
        const env = new LexEnv(this, func, upper, num);
        this.stack.push(env);
        func.addLexEnv(env);
        this.top = this.stack.length - 1;
    }

    popEnv() {
        this.top = this.stack[this.top].upper;
    }

    currentTop(): number {
        return this.top;
    }

    resetTop(top: number) {
        DebugAsserts.assert(top !== undefined, 'top must defined');
        this.top = top;
    }

    getTop(level: number): LexEnv {
        // let topEnv = this.stack[this.stack.length - 1];
        if (this.top < 0) {
            // todo: logger
            return new UnderflowLexEnv(this, level);
        }

        let topEnv = this.stack[this.top];
        let index = this.top;

        while (level > 0) {
            if (index <= 0) {
                // todo: logger
                return new UnderflowLexEnv(this, level);
            }
            level--;
            index = topEnv.upper;
            topEnv = this.stack[index];
        }
        return topEnv;
    }
}
