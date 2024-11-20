import { Type } from "./base/Type";

export class MethodParameter {
    private name: string = '';
    private type!: Type;
    private optional: boolean = false;
    private dotDotDotToken: boolean = false;

    constructor() {
    }

    public getName() {
        return this.name;
    }

    public setName(name: string) {
        this.name = name;
    }

    public getType() {
        return this.type;
    }

    public setType(type: Type) {
        this.type = type;
    }

    public isOptional() {
        return this.optional;
    }

    public setOptional(optional: boolean) {
        this.optional = optional;
    }

    public hasDotDotDotToken() {
        return this.dotDotDotToken;
    }

    public setDotDotDotToken(dotDotDotToken: boolean) {
        this.dotDotDotToken = dotDotDotToken;
    }
}