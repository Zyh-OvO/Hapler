import { ArkClass } from "./ArkClass";
import { ArkDecorator } from "./ArkDecorator";

enum BaseType { BOOLEAN, NUMBER, BIGINIT, STRING,
    ARRAY, SET, MAP, COLLECTIONS_ARRAY, COLLECTIONS_SET, COLLECTIONS_MAP, 
    ENUM, CLASS, OBJECT, UNION, OTHERS }

type FieldType = {
   category: BaseType,
   name: string,
   genericTypes: FieldType[]
}

export class ArkField {
    // Field type
    private type: FieldType;
    // Field name
    private name: string;
    // Has ? in origin code
    private _isOptional: boolean;
    // Initializer for a field in string format
    private initializer: string;
    // Decorators
    private decorators: ArkDecorator[] = [];
    // modifiers, include static, public ...
    private modifiers: string[] = [];
    private declaringClass: ArkClass

    constructor(n: string) {
        this.name = n;
    }

    public getType(): FieldType {
        return this.type;
    }

    public setType(t: FieldType): void {
        this.type = t;
    }

    public getName(): string {
        return this.name;
    }

    public setName(n: string): void {
        this.name = n;
    }

    public isOptional(): boolean {
        return this._isOptional;
    }

    public setIsOptional(isOptional: boolean): void {
        this._isOptional = isOptional;
    }

    public getInitializer(): string {
        return this.initializer;
    }

    public setInitializer(i: string): void {
        this.initializer = i;
    }

    public static extractRightSideOfAssignment(codeLine: string): string {
        // get the content after '='
        const match = codeLine.match(/=(.*)\s*;?\s*$/);
        return match ? match[1].trim() : '';
    }

    public getDecorators(): ArkDecorator[] {
        return this.decorators;
    }

    public addDecorator(decorator: ArkDecorator): void {
        this.decorators.push(decorator);
    }

    public isStatic(): boolean {
        for (let modifier in this.modifiers) {
            if (modifier == 'StaticKeyword') {
                return true;
            }
        }
        return false;
    }

    public getModifiers(): string[] {
        return this.modifiers;
    }

    public addModifier(modifiers: string) {
        this.modifiers.push(modifiers);
    }

    public setDeclaringClass(arkClass: ArkClass) {
        this.declaringClass = arkClass
    }

    public getDeclaringClass(): ArkClass {
        return this.declaringClass
    }
}
