import { MirLexVar } from '../../model/mir/Mir';
import { MirFunc } from '../../model/mir/MirFunc';
import Logger, { LOG_MODULE_TYPE } from '../../../utils/logger';

const logger = Logger.getLogger(LOG_MODULE_TYPE.HAPLER, 'LexEnv');

export class LexEnv {
    private stack_: LexStack;
    private func_: MirFunc; // define func
    private upper_?: LexEnv; // upper lex env index
    private slots: MirLexVar[];

    constructor(stack: LexStack, func: MirFunc, num: number, upper?: LexEnv) {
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
        if (!this.slots[slot]) {
            logger.warn(`underflow slot ${slot} as ${this.stack_.envCounter}`);
            this.slots[slot] = new MirLexVar(`$e${this.stack_.envCounter}`, this.func_);
            this.stack_.envCounter++;
        }
        return this.slots[slot];
    }

    get upper(): LexEnv | undefined {
        return this.upper_;
    }

    get func(): MirFunc {
        return this.func_;
    }
}

export class UnderflowLexEnv extends LexEnv {
    level: number;

    constructor(stack: LexStack, level: number, mirFunc?: MirFunc) {
        super(stack, mirFunc ?? new MirFunc('', -1), 0);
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
    private top_?: LexEnv;

    constructor() {
        this.stack = [];
    }

    length(): number {
        return this.stack.length;
    }

    addSendable(func: MirFunc, num: number) {
        const upper = this.top_;
        const env = new LexEnv(this, func, num, upper);
        this.sendableEnv = env;
    }

    getSendableEnv(): LexEnv {
        return this.sendableEnv!;
    }

    pushEnv(func: MirFunc, num: number): LexEnv {
        const upper = this.top_;
        const env = new LexEnv(this, func, num, upper);
        this.stack.push(env);
        func.addLexEnv(env);
        this.top_ = env;
        return env;
    }

    popEnv() {
        this.top_ = this.top_?.upper;
    }

    underflow(level: number, mirFunc?: MirFunc): LexEnv {
        let env = new UnderflowLexEnv(this, level);
        this.stack.push(env);
        return env;
    }

    top(): LexEnv | undefined {
        return this.top_;
    }

    resetTop(top: LexEnv) {
        this.top_ = top;
    }

    getTop(level: number): LexEnv {
        let env = this.top_;

        while (level > 0) {
            if (!env) {
                break;
            }
            level--;
            env = env?.upper;
        }
        if (!env) {
            logger.warn(`underflow slot ${level}`);
            env = this.underflow(level);
        }
        return env;
    }
}
