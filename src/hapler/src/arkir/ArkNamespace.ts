import { ArkClass } from "./ArkClass";

export class ArkNamespace {
    // Name
    private name: string;
    // Default class use to put the non-member functions (not in a class)
    private defaultClass!: ArkClass;
    // Classes in the namespace
    private classes: ArkClass[] = [];
    // namespaces in this namespace
    private namespaces: ArkNamespace[] = [];

    constructor(name: string) {
        this.name = name;
    }

    public getName(): string {
        return this.name;
    }

    public setName(name: string): void {
        this.name = name;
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
}
