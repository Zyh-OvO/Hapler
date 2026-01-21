import { SceneOptions } from '../../Config';
import path from 'path';

interface StringMap {
    [key: string]: string;
}

const DTS_SUFFIX = '.d.ts';
const DETS_SUFFIX = '.d.ets';
const NATIVE = '@native:';
const AT = '@';

function dtsName(name: string): string {
    if (name.endsWith(DTS_SUFFIX)) {
        return name.substring(0, name.length - DTS_SUFFIX.length);
    }
    if (name.endsWith(DETS_SUFFIX)) {
        return name.substring(0, name.length - DETS_SUFFIX.length);
    }
    return name;
}

export class SdkMap {
    bundleMap: Map<string, string>;
    kitsMap: Map<string, string>;
    globalAPIDefFiles: string[];

    constructor(bundleMap: Map<string, string>, kitsMap: Map<string, string>, globalAPIDefFiles: string[]) {
        this.bundleMap = bundleMap;
        this.kitsMap = kitsMap;
        this.globalAPIDefFiles = globalAPIDefFiles;
    }

    static fromOptions(options: SceneOptions): SdkMap {
        let bundles: StringMap = (options.bundleMap || {}) as any as StringMap;
        let bundleMap: Map<string, string> = new Map();
        for (let k in bundles) {
            if (Object.prototype.hasOwnProperty.call(bundles, k)) {
                let v = bundles[k];
                let n = dtsName(path.basename(v));
                if (n) {
                    bundleMap.set(k, n);
                }
            }
        }

        let kits: StringMap = (options.kitsMap || {}) as any as StringMap;
        let kitsMap: Map<string, string> = new Map();
        for (let k in kits) {
            if (Object.prototype.hasOwnProperty.call(kits, k)) {
                let v = kits[k];
                let n = dtsName(v);
                if (n) {
                    kitsMap.set(k, n);
                }
            }
        }
        return new SdkMap(bundleMap, kitsMap, []);
    }

    map(src: string): string {
        if (this.bundleMap.has(src)) {
            return this.bundleMap.get(src)!;
        }
        if (this.kitsMap.has(src)) {
            return this.kitsMap.get(src)!;
        }
        // replace imports such as @native:ohos.curves to @ohos.curves
        if (src.startsWith(NATIVE)) {
            return src.replace(NATIVE, AT);
        }
        return src;
    }
}