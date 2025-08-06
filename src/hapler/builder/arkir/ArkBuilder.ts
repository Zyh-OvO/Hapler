import { UNKNOWN_PROJECT_NAME } from '../../../core/common/Const';
import { Scene } from '../../../Scene';
import { MirProj } from '../../model/mir/MirProj';
import { DebugAsserts } from '../../utils/DebugAsserts';
import { ArkFileBuilder } from './ArkFileBuilder';
import { SceneConfig } from '../../../Config';

export class ArkBuilder {
    mirProj: MirProj;
    scene: Scene;
    constructor(mirProj: MirProj, sceneConfig?: SceneConfig) {
        this.mirProj = mirProj;
        this.scene = new Scene();
        this.scene['projectName'] = UNKNOWN_PROJECT_NAME;
        if (sceneConfig) {
            this.scene.buildBasicInfo(sceneConfig);
        }
    }

    getProjectName(): string {
        return this.scene.getProjectName();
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