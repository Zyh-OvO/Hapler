export type AnyKey<T> = { new(): T };

export class AnyMap<T extends Object> {
    private map_: Map<AnyKey<T>, T>;

    constructor() {
        this.map_ = new Map();
    }

    has<V extends T>(key: AnyKey<V>): boolean {
        return this.map_.has(key);
    }

    get<V extends T>(key: AnyKey<V>): V | undefined {
        let v = this.map_.get(key);
        if (v) {
            return v as V;
        }
        return undefined;
    }

    take<V extends T>(key: AnyKey<V>): V | undefined {
        let v = this.map_.get(key);
        this.map_.delete(key);
        if (v) {
            return v as V;
        }
        return undefined;
    }

    set<V extends T>(key: AnyKey<V>, value: V) {
        // this.map_.set(value.constructor as AnyKey<V>, value);
        this.map_.set(key, value);
    }

    clear() {
        this.map_.clear();
    }
}