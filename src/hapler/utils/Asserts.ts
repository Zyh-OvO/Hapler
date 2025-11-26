import Logger, { LOG_MODULE_TYPE } from '../../utils/logger';

const logger = Logger.getLogger(LOG_MODULE_TYPE.HAPLER, 'Asserts');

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
        logger.info(`pass, msg: ${msg}`)
    }
}