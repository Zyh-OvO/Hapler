import { ArkDecorator } from "./ArkDecorator";
import { ArkField } from "./ArkField";
import { ArkFile } from "./ArkFile";
import { ArkMethod } from "./ArkMethod";

export enum ArkClassType { INTERFACE, CLASS, STRUCT, ENUM, OBJECT}

export class ArkClass {
    // Name
    private name: string;
    // Class type
    private type: ArkClassType;
    // Decorators
    private decorators: ArkDecorator[] = [];
    private modifiers: string[] = [];
    private implementClasses: ArkClass[] = [];
    // Father class
    private superClassName: string = '';
    private superClass?: ArkClass | null;
    // Methods in this class
    private methods: ArkMethod[] = [];
    // Fields in this class
    private fields: ArkField[] = [];
    private declaringFile!: ArkFile;
    private defaultMethod: ArkMethod | null = null;

    constructor(name: string, type: ArkClassType) {
        this.name = name;
        this.type = type;
    }

    public getName(): string {
        return this.name;
    }

    public setName(name: string): void {
        this.name = name;
    }

    public getType(): ArkClassType {
        return this.type;
    }

    public setType(type: ArkClassType): void {
        this.type = type;
    }

    public getDecorators(): ArkDecorator[] {
        return this.decorators;
    }

    public addDecorator(decorator: ArkDecorator): void {
        this.decorators.push(decorator);
    }

    public setDecorators(decorators: ArkDecorator[]): void {
        this.decorators = decorators;
    }

    public getSuperClassName() {
        return this.superClassName;
    }

    public setSuperClassName(superClassName: string) {
        this.superClassName = superClassName;
    }

    public getSuperClass(): ArkClass | null | undefined {
        return this.superClass;
    }

    public setSuperClass(superClass: ArkClass) {
        this.superClass = superClass;
    }

    public getMethods(): ArkMethod[] {
        return this.methods;
    }

    public addMethod(method: ArkMethod): void {
        this.methods.push(method);
    }

    public setMethods(methods: ArkMethod[]): void {
        this.methods = methods;
    }

    public getFields(): ArkField[] {
        return this.fields;
    }

    public addField(field: ArkField): void {
        this.fields.push(field);
    }

    public setFields(fields: ArkField[]): void {
        this.fields = fields;
    }

    public addModifier(modifier: string): void {
        this.modifiers.push(modifier);
    }

    public getModifiers(): string[] {
        return this.modifiers;
    }

    public addImplementedClass(arkClass: ArkClass): void {
        this.implementClasses.push(arkClass);
    }

    public setDeclaringFile(arkFile: ArkFile) {
        this.declaringFile = arkFile
    }

    public getDeclaringFile(): ArkFile {
        return this.declaringFile
    }

    public setDefaultArkMethod(defaultMethod: ArkMethod) {
        this.defaultMethod = defaultMethod;
        this.addMethod(defaultMethod);
    }

    public getDefaultArkMethod(): ArkMethod | null {
        return this.defaultMethod;
    }
}