import { StringType, Type, UnknownType } from './Type';
import { Value } from './Value';

/**
 * @category core/base
 */
export class Constant implements Value {
    private value: string;
    private type: Type;

    constructor(value: string, type: Type = UnknownType.getInstance()) {
        this.value = value;
        this.type = type;
    }

    /**
     * Returns the constant's value as a **string**.
     * @returns The constant's value.
     */
    public getValue(): string {
        return this.value;
    }

    public setValue(newValue: string): void {
        this.value = newValue;
    }

    public getUses(): Value[] {
        return [];
    }

    /**
     * Returns the type of this constant.
     * @returns The type of this constant.
     */
    public getType(): Type {
        return this.type;
    }

    public setType(newType: Type): void {
        this.type = newType;
    }

    /**
     * Get a string of constant value in Constant.
     * @returns The string of constant value.
     */
    public toString(): string {
        let str = '';
        if (this.type instanceof StringType) {
            str = '\'' + this.value + '\'';
        } else {
            str = this.value;
        }
        return str;
    }
}