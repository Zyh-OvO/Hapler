import { ArkStmt } from "./ArkStmt";

export class ArkMethod {
    // Name
    private name: string;
    // Return Type
    private returnType!: string;
    // Parameters in string format
    private parameters: string[] = [];
    // modifiers
    private modifiers: string[] = [];
    // statements of this method
    private statements: ArkStmt[] = [];

    constructor(name: string) {
        this.name = name;
    }

    public getName(): string {
        return this.name;
    }

    public setName(name: string): void {
        this.name = name;
    }

    public getReturnType(): string {
        return this.returnType;
    }

    public setReturnType(returnType: string): void {
        this.returnType = returnType;
    }

    public getParameters(): string[] {
        return this.parameters;
    }

    public setParameters(parameters: string[]): void {
        this.parameters = parameters;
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

    public setModifiers(modifiers: string[]) {
        this.modifiers = modifiers;
    }

    public getStatements(): ArkStmt[] {
        return this.statements;
    }

    public setStatements(statements: ArkStmt[]) {
        this.statements = statements;
    }
}