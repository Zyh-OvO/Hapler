import { ArkMethod } from "../core/model/ArkMethod"
import { MethodSignature } from "../core/model/ArkSignature";

export class Source {
    methodSignature: MethodSignature;
    sourceType: string;
    sourceIndex: number = -1;
    callbackIndex: number = -1;
    constructor(methodSignature: MethodSignature, sourceType: string, sourceIndex: string, callbackIndex: string) {
        this.methodSignature = methodSignature;
        this.sourceType = sourceType;
        if (sourceIndex != '') {
            this.sourceIndex = parseInt(sourceIndex) - 1;
        }
        if (callbackIndex != '') {
            this.callbackIndex = parseInt(callbackIndex) - 1;
        }
    }
}