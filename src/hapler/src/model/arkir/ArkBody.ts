import { Local } from "./base/Local";
import { AliasType, AliasTypeDeclaration } from "./base/Type";
import { Cfg } from "./Cfg";

export class ArkBody {
    private locals: Map<string, Local>;
    private cfg: Cfg;
    private aliasTypeMap?: Map<string, [AliasType, AliasTypeDeclaration]>;

    constructor(locals: Set<Local>, cfg: Cfg, aliasTypeMap?: Map<string, [AliasType, AliasTypeDeclaration]>) {
        this.cfg = cfg;
        this.aliasTypeMap = aliasTypeMap;
        this.locals = new Map<string, Local>();
        locals.forEach(local => this.locals.set(local.getName(), local));
    }

    public getLocals(): Map<string, Local> {
        return this.locals;
    }

    public setLocals(locals: Set<Local>): void {
        if (!this.locals) {
            this.locals = new Map<string, Local>();
        }
        locals.forEach(local => this.locals.set(local.getName(), local));
    }

    public getCfg(): Cfg {
        return this.cfg;
    }

    public setCfg(cfg: Cfg): void {
        this.cfg = cfg;
    }

    public getAliasTypeMap(): Map<string, [AliasType, AliasTypeDeclaration]> | undefined {
        return this.aliasTypeMap;
    }

    public getAliasTypeByName(name: string): AliasType | null {
        const aliasTypeInfo: [AliasType, AliasTypeDeclaration] | undefined = this.aliasTypeMap?.get(name);
        if (aliasTypeInfo) {
            return aliasTypeInfo[0];
        }
        return null;
    }
}