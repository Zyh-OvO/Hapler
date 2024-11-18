import { Asserts } from "../../utils/Asserts";
import { ArkClass, ArkClassType } from "./ArkClass";
import { ArkFile } from "./ArkFile";
import { ArkMethod } from "./ArkMethod";
import { ArkScene } from "./ArkScene";

export class ArkInstinct {
    public static readonly fileName: string = "Ark";
    public static readonly clsName: string = "ArkInstinct";
    private static intance?: ArkInstinct;
    private arkFile_: ArkFile;
    private arkCls_: ArkClass;
    private constructor(arkFile_: ArkFile, arkCls_: ArkClass) {
        this.arkFile_ = arkFile_;
        this.arkCls_ = arkCls_;
    }

    static init(scene: ArkScene) {
        scene.addFile(ArkInstinct.getFile());
    }

    static getInstance(): ArkInstinct {
        if (!ArkInstinct.intance) {
            let file = new ArkFile(ArkInstinct.fileName);
            let cls = new ArkClass(ArkInstinct.clsName, ArkClassType.CLASS);
            cls.setDeclaringFile(file);
            file.addClass(cls);
            ArkInstinct.intance = new ArkInstinct(file, cls);
        }
        return ArkInstinct.intance;
    }

    static getFile(): ArkFile {
        return ArkInstinct.getInstance().arkFile_
    }

    static getClass(): ArkClass {
        return ArkInstinct.getInstance().arkCls_
    }

    static getMethod(name:string): ArkMethod{
        let cls = ArkInstinct.getClass(); 
        // if(cls.getMethods().includes(name))
        return Asserts.todo("finish get method");
    }
}