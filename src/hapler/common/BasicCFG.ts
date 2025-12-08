export class BasicCFG<T> {
    entry: T;
    nexts_: Map<T, T[]> = new Map();
    prevs_: Map<T, T[]> = new Map();

    constructor(entry: T) {
        this.entry = entry;
    }

    public link(p: T, n: T) {
        let nexts = this.nexts(p)!;
        if (!nexts.includes(n)) {
            nexts.push(n);
        }
        let prevs = this.prevs(n);
        if (!prevs.includes(p)) {
            prevs.push(p);
        }
    }

    public nexts(p: T): T[] {
        if (!this.nexts_.has(p)) {
            this.nexts_.set(p, []);
        }
        return this.nexts_.get(p)!;
    }

    public prevs(n: T): T[] {
        if (!this.prevs_.has(n)) {
            this.prevs_.set(n, []);
        }
        return this.prevs_.get(n)!;
    }
}