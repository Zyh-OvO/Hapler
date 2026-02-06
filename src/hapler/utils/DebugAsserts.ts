import Logger, { LOG_MODULE_TYPE } from '../../utils/logger';

const logger = Logger.getLogger(LOG_MODULE_TYPE.HAPLER, 'DebugAsserts');

export class DebugAsserts {
    static DEBUG = true;

    static assert(cond: boolean, msg?: string) {
        if (!DebugAsserts.DEBUG) {
            return;
        }
        if (!cond) {
            logger.error(`assert failed, msg ${msg}, stack: ${new Error().stack}`);
            throw new Error(`assert failed, msg: ${msg}`);
        }
    }

    static assertTrue(cond: any, msg?: string): asserts cond {
        if (!DebugAsserts.DEBUG) {
            return;
        }
        if (!cond) {
            logger.error(`assertTrue failed, msg ${msg}, stack: ${new Error().stack}`);
            throw new Error(`assert failed, msg: ${msg}`);
        }
    }

    static assertNot(cond: boolean, msg: string) {
        if (!DebugAsserts.DEBUG) {
            return;
        }
        if (cond) {
            logger.error(`assertNot failed, msg ${msg}, stack: ${new Error().stack}`);
            throw new Error(`assertNot failed, msg: ${msg}`);
        }
    }

    static assertCond(cond: () => boolean, msg: string) {
        if (!DebugAsserts.DEBUG) {
            return;
        }
        if (!cond()) {
            logger.error(`assertCond failed, msg ${msg}, stack: ${new Error().stack}`);
            throw new Error(`assert failed, msg: ${msg}`);
        }
    }

    static assertEq<T>(left: T, right: T, msg: string) {
        if (!DebugAsserts.DEBUG) {
            return;
        }
        if (left !== right) {
            logger.error(`assertEq failed, msg ${msg}, stack: ${new Error().stack}`);
            throw new Error(`assertEq failed, ${left} !== ${right}, msg: ${msg}`);
        }
    }

    static assertNe<T>(left: T, right: T, msg: string) {
        if (!DebugAsserts.DEBUG) {
            return;
        }
        if (right === right) {
            logger.error(`assertNe failed, msg ${msg}, stack: ${new Error().stack}`);
            throw new Error(`assertNe failed, ${left} === ${right}, msg: ${msg}`);
        }
    }
}