import { ArkFieldRef } from "./ArkFieldRef";

export class ArkStmt {
    // Field or local variable of Operands in a statement
    private fieldRefs: ArkFieldRef[] = [];
    // Original codes
    private originalCode: string;

    constructor(originalCode: string) {
        this.originalCode = originalCode;
    }

    public getFieldRefs(): ArkFieldRef[] {
        return this.fieldRefs;
    }

    public setFieldRefs(fieldRefs: ArkFieldRef[]): void {
        this.fieldRefs = fieldRefs;
    }

    public getOriginalCode(): string {
        return this.originalCode;
    }

    public setOriginalCode(code: string): void {
        this.originalCode = code;
    }

    public addFieldRef(fieldRef: ArkFieldRef): void {
        this.fieldRefs.push(fieldRef);
    }
}