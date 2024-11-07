export class ArkImportElement {
    // import element
    private elementName: string;
    // whether import has bracket
    private namedImport: boolean;

    constructor(elementName: string, namedImport: boolean) {
        this.elementName = elementName;
        this.namedImport = namedImport;
    }

    public getElementName(): string {
        return this.elementName;
    }

    public isNamedImport(): boolean {
        return this.namedImport;
    }

    public equals(other: ArkImportElement): boolean {
        return this.elementName === other.elementName && this.namedImport === other.namedImport;
    }
}