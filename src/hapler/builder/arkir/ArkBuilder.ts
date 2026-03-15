import { UNKNOWN_PROJECT_NAME } from '../../../core/common/Const';
import { Scene } from '../../../Scene';
import { MirProj } from '../../model/mir/MirProj';
import { ArkFileBuilder } from './ArkFileBuilder';
import { SceneConfig, SceneOptions } from '../../../Config';
import { SdkMap } from '../../utils/SdkMap';
import { MirModule } from '../../model/mir/MirModule';

export class ArkBuilder {
    scene: Scene;
    sdkMap: SdkMap;

    constructor(sceneConfig?: SceneConfig, options?: SceneOptions) {
        this.scene = new Scene();
        this.scene['projectName'] = UNKNOWN_PROJECT_NAME;
        if (sceneConfig) {
            this.scene.buildBasicInfo(sceneConfig);
        }
        this.sdkMap = SdkMap.fromOptions(options || {});
    }

    getProjectName(): string {
        return this.scene.getProjectName();
    }

    fromProject(mirProj: MirProj): Scene {
        for (let arkModule of mirProj.modules()) {
            let builder = new ArkFileBuilder(this, arkModule);
            let file = builder.build();
            this.scene.setFile(file);
        }
        return this.scene;
    }

    fromModule(mirModule: MirModule){
        const builder = new ArkFileBuilder(this,mirModule);
        const file = builder.build();
        this.scene.setFile(file);
    }
}