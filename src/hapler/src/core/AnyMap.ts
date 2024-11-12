export type AnyKey<T> = { new(): T };

export class AnyMap<T> {
    private map_: Map<AnyKey<T>, T>;
    constructor() {
        this.map_ = new Map();
    }

    get<V extends T>(key: AnyKey<V>): V | undefined {
        let v = this.map_.get(key);
        if (v) {
            return v as V;
        }
        return undefined;
    }

    take<V extends T>(key: AnyKey<V>): V | undefined {
        let v = this.map_.delete(key);
        if (v) {
            return v as V;
        }
        return undefined;
    }

    set(key: AnyKey<T>, value: T) {
        this.map_.set(key, value);
    }
}