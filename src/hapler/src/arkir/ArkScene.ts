import { ArkFile } from "./ArkFile";

/*
 * Scene architecture:
 *
 *            ArkFile
 *            |     \
 *            v      v
 *    ArkNamespace -> ArkClass
 *                  /      |
 *                 v       v
 *            ArkMethod   ArkField
 *               |
 *               v
 *            ArkStmt
 *               |
 *               v
 *            ArkFieldRef
 */
export class ArkScene {
    // All of ArkFiles
    private files: ArkFile[] = [];

    constructor() {
    }

    public getFiles(): ArkFile[] {
        return this.files;
    }

    public addFile(arkFile: ArkFile): void {
        this.files.push(arkFile);
    }

    public setFiles(files: ArkFile[]): void {
        this.files = files;
    }

    public findFileByName(fileName: string): ArkFile | undefined {
        return this.files.find(file => file.getName() === fileName);
    }

    public findFileByPath(filePath: string): ArkFile | undefined {
        return this.files.find(file => file.getFilePath() === filePath);
    }
}