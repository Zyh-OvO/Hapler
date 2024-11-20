/**
 * @category core/base
 */
export class Decorator {
    kind: string;
    content: string = '';
    param: string = '';
    constructor(name: string) {
        this.kind = name;
    }
    public getKind(): string {
        return this.kind;
    }
    public setContent(content: string): void {
        this.content = content;
    }
    public getContent(): string {
        return this.content;
    }
    public setParam(param: string): void {
        this.param = param;
    }
    public getParam(): string {
        return this.param;
    }
}