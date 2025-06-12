import { Stmt } from "../core/base/Stmt";
import { Value } from "../core/base/Value";

export class TaintFact {
    private value: Value;
    private path: Stmt[] = [];
    constructor(value: Value) {
        this.value = value;
    }

    public getValue(): Value {
        return this.value;
    }

    public addPath(path: Stmt) {
        this.path.push(path);
    }

    public addPaths(paths: Stmt[]) {
        this.path = this.path.concat(paths);
    }

    public getPath(): Stmt[] {
        return this.path;
    }
}