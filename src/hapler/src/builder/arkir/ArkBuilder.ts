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

    build(): Scene {
        for (let arkModule of this.mirProj.modules()) {
            let builder = new ArkFileBuilder(this,arkModule);
            this.scene.addFile(builder.build());
        }
        return this.scene;
    }
}