import { ArkClass } from "./ArkClass";
import { ArkImportElement } from "./ArkImportElement";
import { ArkNamespace } from "./ArkNamespace";

export class ArkFile {
    // Name
    private name: string;
    // File's original absolute path
    private filePath: string = "";
    // Default class to put the non-member functions (not in a class)
    private defaultClass!: ArkClass;
    // Classes in this file
    private classes: ArkClass[] = [];
    // Namespaces in this file
    private namespaces: ArkNamespace[] = [];
    // Imports in this file
    private importInfoMap: Map<string, ArkImportElement[]> = new Map<string, ArkImportElement[]>();

    constructor(name: string) {
        this.name = name;
    }

    public getName(): string {
        return this.name;
    }

    public setName(name: string): void {
        this.name = name;
    }

    public getFilePath(): string {
        return this.filePath;
    }

    public setFilePath(filePath: string): void {
        this.filePath = filePath;
    }

    public getDefaultClass(): ArkClass {
        return this.defaultClass;
    }

    public setDefaultClass(defaultClass: ArkClass): void {
        this.defaultClass = defaultClass;
    }

    public getClasses(): ArkClass[] {
        return this.classes;
    }

    public addClass(arkclass: ArkClass): void {
        this.classes.push(arkclass);
    }

    public setClasses(classes: ArkClass[]): void {
        this.classes = classes;
    }

    public getNamespaces(): ArkNamespace[] {
        return this.namespaces;
    }

    public addNamespace(arkNamespace: ArkNamespace): void {
        this.namespaces.push(arkNamespace);
    }

    public setNamespaces(namespaces: ArkNamespace[]): void {
        this.namespaces = namespaces;
    }

    public getImportInfoMap(): Map<string, ArkImportElement[]> {
        return this.importInfoMap;
    }

    public getImportInfoBy(name: string): ArkImportElement[] | undefined {
        return this.importInfoMap.get(name);
    }

    public addImportInfo(importSource: string, elementName: string, namedImport: boolean) {
        if (!this.importInfoMap.has(importSource)) {
            this.importInfoMap.set(importSource, []);
        }
        if (elementName !== "") {
            const importElements = this.importInfoMap.get(importSource)!;
            let importElement = new ArkImportElement(elementName, namedImport);
            let alreadyExists = false;
            for (let element of importElements) {
                if (element.equals(importElement)) {
                    alreadyExists = true;
                    break;
                }
            }
            if (!alreadyExists) {
                importElements.push(importElement);
            }
        }
    }

    public getClassByName(name:string): ArkClass | undefined {
        return this.classes.find(arkClass => arkClass.getName() === name)
    }
}
