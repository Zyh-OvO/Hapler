import { FileSignature } from "../../model/arkir/ArkSignature";
import { UNKNOWN_PROJECT_NAME } from "../../model/arkir/Const";
import { Scene } from "../../model/arkir/Scene";
import { MirProj } from "../../model/mir/MirProj";
import { ArkFileBuilder } from "./ArkFileBuilder";

export class ArkBuilder {
    mirProj: MirProj;
    scene: Scene;
    constructor(mirProj: MirProj) {
        this.mirProj = mirProj;
        this.scene = new Scene();
    }

    getProjectName(): string {
        return UNKNOWN_PROJECT_NAME;
    }

    build(): Scene {
        for (let arkModule of this.mirProj.modules()) {
            let builder = new ArkFileBuilder(this, arkModule);
            let file = builder.build();
            this.scene.setFile(file);
        }
        return this.scene;
    }
}