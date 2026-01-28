import Logger, { LOG_MODULE_TYPE } from '../../utils/logger';

const logger = Logger.getLogger(LOG_MODULE_TYPE.HAPLER, 'Asserts');

export class Asserts {
    static assert(cond: boolean, msg: string) {
        if (!cond) {
            logger.error(`assert failed, msg ${msg}, stack: ${new Error().stack}`);
            throw new Error(`assert failed, msg: ${msg}`);
        }
    }

    static unreachable(msg: string): any {
        logger.error(`unreachable, msg ${msg}, stack: ${new Error().stack}`);
        throw new Error(`unreachable, msg: ${msg}`);
    }

    static todo(msg: string): any {
        logger.error(`todo, msg ${msg}, stack: ${new Error().stack}`);
        throw new Error(`todo, msg: ${msg}`)
    }

    static pass(msg: string) {
        logger.info(`pass, msg: ${msg}`)
    }
}