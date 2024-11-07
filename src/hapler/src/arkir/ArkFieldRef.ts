export class ArkFieldRef {
    private base: string;
    private name: string;

    constructor(name: string, base: string = THIS) {
        this.name = name;
        this.base = base;
    }

    public getName(): string {
        return this.name;
    }

    public getBase(): string {
        return this.base;
    }

    public toString(): string {
        return this.base + '.' + this.name;
    }
}
