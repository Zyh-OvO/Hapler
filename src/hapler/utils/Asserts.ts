import Logger, { LOG_MODULE_TYPE } from './logger';

const logger = Logger.getLogger(LOG_MODULE_TYPE.ABC2ARKIR, 'Asserts');

export class Asserts {
    static assert(cond: boolean, msg: string) {
        if (!cond) {
            logger.error(`assert failed, stack: ${new Error().stack}`)
            throw new Error(`assert failed, msg: ${msg}`);
        }
    }

    static unreachable(msg: string): any {
        throw new Error(`unreachable, msg: ${msg}`);
    }

    static todo(msg: string): any {
        throw new Error(`todo, msg: ${msg}`)
    }

    static pass(msg: string) {
        logger.warn(`pass, msg: ${msg}`)
    }
}