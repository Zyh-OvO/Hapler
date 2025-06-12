import { UNKNOWN_PROJECT_NAME } from "../../../core/common/Const";
import { Scene } from "../../../Scene";
import { MirProj } from "../../model/mir/MirProj";
import { DebugAsserts } from "../../utils/DebugAsserts";
import { ArkFileBuilder } from "./ArkFileBuilder";

export class ArkBuilder {
    mirProj: MirProj;
    scene: Scene;
    constructor(mirProj: MirProj) {
        this.mirProj = mirProj;
        this.scene = new Scene();
        this.scene["projectName"] = UNKNOWN_PROJECT_NAME;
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