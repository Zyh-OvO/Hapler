import Logger, { LOG_MODULE_TYPE } from '../../../utils/logger';

const logger = Logger.getLogger(LOG_MODULE_TYPE.HAPLER, 'AbcName');

export enum NamePrefix {
    Bundle = '@bundle',
    Normalized = '@normalized',
}

export class AbcName {
    static readonly NORMALIZED_SEP = '&';
    static readonly NS_SEP = ':';
    static readonly DOT_SEP = '.';

    static bundle(request: string): string {
        return '/' + request.replace(/^&|&$/g, '').replace(/\//g, '.');
    }

    static normalized(request: string) {
        let parts = request.split(AbcName.NORMALIZED_SEP);
        const tag = parts[0];
        const mod = parts[1];
        const bundle = parts[2];
        const path = parts[3];
        const version = parts[4];
        logger.debug(`${tag} ${mod} ${bundle} ${path} ${version}`);
        // dot path. replace '/' to '.', because code file name
        const dpath = path.replace(/\//g,'.');
        return `/${dpath}&${version}`;
    }

    static bundleName(name: string): string {
        let [pre, tail] = name.split(':', 2);
        switch (pre) {
            case NamePrefix.Bundle: {
                name = AbcName.bundle(tail);
                break;
            }
            case NamePrefix.Normalized: {
                name = AbcName.normalized(tail);
                break;
            }
            default: {
                name = '';
                break;
            }
        }
        return name;
    }

    static readonly PKG_MODULE = 'pkg_modules@';
    static readonly PKG_OHPM = 'pkg_modules..ohpm';
    static readonly PKG_NORMALIZED = '&@';

    static isLibFile(name: string): boolean {
        if (name.startsWith(AbcName.PKG_MODULE)) {
            return true;
        }
        if (name.startsWith(AbcName.PKG_OHPM)) {
            return true;
        }
        if (name.startsWith(AbcName.PKG_NORMALIZED)) {
            return true;
        }
        return false;
    }

    static isSysFile(name: string): boolean {
        return name.startsWith('_') || name.startsWith('@');
    }
}