import { DebugAsserts } from './utils/DebugAsserts';
import { en } from 'typedoc-plugin-markdown/dist/internationalization';

export class HaplerConfigs {
    // if there is an exception, break the building
    static BREAK_ON_THROW = false;

    public static debugAsserts(enable: boolean = true) {
        DebugAsserts.DEBUG = enable;
    }

    public static breakThrow(enable: boolean = true) {
        HaplerConfigs.BREAK_ON_THROW = enable;
    }

    public static enableDebug(enable: boolean = true) {
        HaplerConfigs.debugAsserts(enable);
        HaplerConfigs.breakThrow(enable);
    }
}