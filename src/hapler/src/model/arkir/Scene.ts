import fs from 'fs';
import path from 'path';

import Logger, { LOG_MODULE_TYPE } from '../../utils/logger';
import { ImportInfo } from './ArkImport';
import { ArkFile } from './ArkFile';
import { ArkNamespace } from './ArkNamespace';
import { ArkClass } from './ArkClass';
import { ArkMethod } from './ArkMethod';
import { ArkExport } from './ArkExport';
import { SceneConfig } from './Config';
import { ClassSignature, FileSignature, MethodSignature, NamespaceSignature } from './ArkSignature';

const logger = Logger.getLogger(LOG_MODULE_TYPE.ARKANALYZER, 'Scene');

enum SceneBuildStage {
    BUILD_INIT,
    CLASS_DONE,
    METHOD_DONE,
};

/**
 * The Scene class includes everything in the analyzed project.
 * We should be able to re-generate the project's code based on this class.
 */
export class Scene {
    private projectName: string = '';
    private projectFiles: string[] = [];
    private realProjectDir: string = '';

    private moduleScenesMap: Map<string, ModuleScene> = new Map();
    private modulePath2NameMap: Map<string, string> = new Map<string, string>();

    private globalImportInfos: ImportInfo[] = [];

    // signature string to model
    private filesMap: Map<string, ArkFile> = new Map();
    private namespacesMap: Map<string, ArkNamespace> = new Map();
    private classesMap: Map<string, ArkClass> = new Map();
    private methodsMap: Map<string, ArkMethod> = new Map();
    // TODO: type of key should be signature object
    private sdkArkFilesMap: Map<string, ArkFile> = new Map<string, ArkFile>();
    private sdkGlobalMap: Map<string, ArkExport> = new Map<string, ArkExport>();
    private ohPkgContentMap: Map<string, { [k: string]: unknown }> = new Map<string, { [k: string]: unknown }>();
    private ohPkgFilePath: string = '';
    private ohPkgContent: { [k: string]: unknown } = {};

    private buildStage: SceneBuildStage = SceneBuildStage.BUILD_INIT;

    constructor() {
    }

    public getStage(): SceneBuildStage {
        return this.buildStage;
    }

    /**
     * Build scene object according to the {@link SceneConfig}. This API implements 3 functions. 
     * First is to build scene object from {@link SceneConfig}, second is to generate {@link ArkFile}s, 
     * and the last is to collect project import infomation.
     * @param sceneConfig - a sceneConfig object, which is usally defined by user or Json file.
     * @example
     * 1. Build Scene object from scene config

    ```typescript
    // build config
    const projectDir = ... ...;
    const sceneConfig = new SceneConfig();
    sceneConfig.buildFromProjectDir(projectDir);

    // build scene
    const scene = new Scene();
    scene.buildSceneFromProjectDir(sceneConfig);
    ```
    */
    public buildSceneFromProjectDir(sceneConfig: SceneConfig) {
        this.buildBasicInfo(sceneConfig);
        this.collectProjectImportInfos();
    }

    /**
     * Set the basic information of the scene using a config, 
     * such as the project's name, real path and files.
     * @param sceneConfig - the config used to set the basic information of scene.
     */
    public buildBasicInfo(sceneConfig: SceneConfig) {
        this.projectName = sceneConfig.getTargetProjectName();
        this.realProjectDir = fs.realpathSync(sceneConfig.getTargetProjectDirectory());
        this.projectFiles = sceneConfig.getProjectFiles();
    }

    public buildModuleScene(moduleName: string, modulePath: string) {
        if (this.moduleScenesMap.get(moduleName)) {
            return;
        }

        let moduleScene = new ModuleScene();
        moduleScene.ModuleScenBuilder(moduleName, modulePath, this);
        this.moduleScenesMap.set(moduleName, moduleScene);
    }

    /**
     * Get the absolute path of current project.
     * @returns The real project's directiory.
     * @example
     * 1. get real project directory, such as:
     ```typescript
     let projectDir = projectScene.getRealProjectDir(); 
     ```
     */
    public getRealProjectDir(): string {
        return this.realProjectDir;
    }

    /**
     * Returns the **string** name of the project.
     * @returns The name of the project.
     */
    public getProjectName(): string {
        return this.projectName;
    }

    public getProjectFiles() {
        return this.projectFiles;
    }

    public getSdkGlobal(globalName: string): ArkExport | null {
        return this.sdkGlobalMap.get(globalName) || null;
    }

    /**
     * Returns the file based on its signature. 
     * If no file can be found according to the input signature, **null** will be returned.
     * A typical {@link ArkFile} contains: file's name (i.e., its relative path), project's name, 
     * project's dir, file's signature etc.
     * @param fileSignature - the signature of file.
     * @returns a file defined by ArkAnalyzer. **null** will be returned if no file could be found.
     * @example
     * 1. get ArkFile based on file signature.

    ```typescript
    if (...) {
        const fromSignature = new FileSignature();
        fromSignature.setProjectName(im.getDeclaringArkFile().getProjectName());
        fromSignature.setFileName(fileName);
        return scene.getFile(fromSignature);
    }
    ```
     */
    public getFile(fileSignature: FileSignature): ArkFile | null {
        if (this.projectName === fileSignature.getProjectName()) {
            return this.filesMap.get(fileSignature.toString()) || null;
        } else {
            return this.sdkArkFilesMap.get(fileSignature.toString()) || null;
        }
    }

    public setFile(file: ArkFile): void {
        this.filesMap.set(file.getFileSignature().toString(), file);
    }

    /**
     * Get files of a {@link Scene}. Generally, a project includes several ets/ts files that define the different class. We need to generate {@link ArkFile} objects from these ets/ts files.
     * @returns The array of {@link ArkFile} from `scene.filesMap.values()`.
     * @example
     * 1. In inferSimpleTypes() to check arkClass and arkMethod.
     * ```typescript
     * public inferSimpleTypes() {
     *   for (let arkFile of this.getFiles()) {
     *       for (let arkClass of arkFile.getClasses()) {
     *           for (let arkMethod of arkClass.getMethods()) {
     *           // ... ...;
     *           }
     *       }
     *   }
     * }
     * ```
     * 2. To iterate each method
     * ```typescript
     * for (const file of this.getFiles()) {
     *     for (const cls of file.getClasses()) {
     *         for (const method of cls.getMethods()) {
     *             // ... ...
     *         }
     *     }
     * }
     *```
     */
    public getFiles(): ArkFile[] {
        return Array.from(this.filesMap.values());
    }

    public getSdkArkFilesMap() {
        return this.sdkArkFilesMap;
    }

    public getFilesMap() {
        return this.filesMap;
    }

    public addToMethodsMap(method: ArkMethod): void {
        this.methodsMap.set(method.getSignature().toString(), method);
    }

    public hasMainMethod(): boolean {
        return false;
    }

    //Get the set of entry points that are used to build the call graph.
    public getEntryPoints() {
        return [];
    }

    public getOhPkgContent() {
        return this.ohPkgContent;
    }

    public getOhPkgContentMap() {
        return this.ohPkgContentMap;
    }

    public getOhPkgFilePath() {
        return this.ohPkgFilePath;
    }

    public collectProjectImportInfos() {
        this.getFiles().forEach((arkFile) => {
            arkFile.getImportInfos().forEach((importInfo) => {
                this.globalImportInfos.push(importInfo);
            });
        });
    }

    public buildClassDone(): boolean {
        return this.buildStage >= SceneBuildStage.CLASS_DONE;
    }

    public getModuleScene(moduleName: string) {
        return this.moduleScenesMap.get(moduleName);
    }

    public getModuleSceneMap(): Map<string, ModuleScene> {
        return this.moduleScenesMap;
    }
}

export class ModuleScene {
    private projectScene: Scene = new Scene();
    private moduleName: string = '';
    private modulePath: string = '';

    private moduleOhPkgFilePath: string = '';
    private ohPkgContent: { [k: string]: unknown } = {};

    constructor() {
    }

    public ModuleScenBuilder(moduleName: string, modulePath: string, projectScene: Scene, recursively: boolean = false) {
        this.moduleName = moduleName;
        this.modulePath = modulePath;
        this.projectScene = projectScene;

        this.getModuleOhPkgFilePath();
    }

    /**
     * get oh-package.json5
     */
    private getModuleOhPkgFilePath() {
        const moduleOhPkgFilePath = path.resolve(this.projectScene.getRealProjectDir(), path.join(this.modulePath, './oh-package.json5'));
        if (fs.existsSync(moduleOhPkgFilePath)) {
            this.moduleOhPkgFilePath = moduleOhPkgFilePath;
        }
    }

    /**
     * get nodule name
     * @returns return module name
     */
    public getModuleName(): string {
        return this.moduleName;
    }

    public getModulePath(): string {
        return this.modulePath;
    }

    public getOhPkgFilePath() {
        return this.moduleOhPkgFilePath;
    }

    public getOhPkgContent() {
        return this.ohPkgContent;
    }
}