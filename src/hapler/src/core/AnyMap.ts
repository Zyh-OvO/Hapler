export type AnyKey<T> = { new(): T };

export class AnyMap<T> {
    private map_: Map<AnyKey<T>, T>;
    constructor() {
        this.map_ = new Map();
    }

    get(key: AnyKey<T>): T | undefined {
        return this.map_.get(key);
    }

    take(key: AnyKey<T>) {
        return this.map_.delete(key);
    }

    set(key: AnyKey<T>, value: T) {
        this.map_.set(key, value);
    }
}