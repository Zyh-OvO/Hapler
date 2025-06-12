import { ArkMethod } from "../core/model/ArkMethod"

export class Santization {
    method: ArkMethod;
    paramIndex: number[];
    constructor(method: ArkMethod, params: number[]) {
        this.method = method;
        this.paramIndex = params;
    }
}