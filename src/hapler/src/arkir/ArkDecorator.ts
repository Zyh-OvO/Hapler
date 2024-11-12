export abstract class ArkDecorator {
    // Indicated type in decorator
    // e.g. @Type(() => TestA)
    //  type = 'TestA'
    private type: string;

    constructor(t: string) {
        this.type = t;
    }

    public getType(): string {
        return this.type;
    }

    public setType(value: string): void {
        this.type = value;
    }
}