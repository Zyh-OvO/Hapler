import { Asserts } from "../../utils/Asserts";
import { MirMeta } from "../mir/Mir";
import { ArkClass } from "./ArkClass";
import { ArkFile } from "./ArkFile";
import { ArkMethod } from "./ArkMethod";
import { ClassSignature, FileSignature } from "./ArkSignature";
import { Constant } from "./base/Constant";
import { Value } from "./base/Value";
import { UNKNOWN_PROJECT_NAME } from "./Const";
import { Scene } from "./Scene";
import Logger, { LOG_MODULE_TYPE } from '../../utils/logger';

const logger = Logger.getLogger(LOG_MODULE_TYPE.ABC2ARKIR, 'ArkInstinct');

export class ArkInstinct {
    public static readonly fileName: string = "Ark";
    public static readonly clsName: string = "ArkInstinct";
    private static intance?: ArkInstinct;
    private arkFile_: ArkFile;
    private arkCls_: ArkClass;
    private constVarMap: Map<MirMeta,Constant> = new Map();
    private constructor(arkFile_: ArkFile, arkCls_: ArkClass) {
        this.arkFile_ = arkFile_;
        this.arkCls_ = arkCls_;
    }

    static init(scene: Scene) {
        scene.setFile(ArkInstinct.getFile());
    }

    static getInstance(): ArkInstinct {
        if (!ArkInstinct.intance) {
            let file = new ArkFile();
            file.setFileSignature(new FileSignature(UNKNOWN_PROJECT_NAME,ArkInstinct.fileName));
            let cls = new ArkClass();
            cls.setSignature(new ClassSignature(ArkInstinct.clsName,file.getFileSignature()));
            file.addArkClass(cls);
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

    static getValue(mirMeta:MirMeta): Constant|undefined{
        let instance = ArkInstinct.getInstance();
        switch(mirMeta){
            case MirMeta.HOLE:
            case MirMeta.GLOBAL:
                return instance.getOrInitConstVar(mirMeta);
            default:
                logger.warn("unfinished mirMeta-Const")
        }
        return undefined;
    }

    getOrInitConstVar(mirMeta: MirMeta): Constant{
        if(!this.constVarMap.has(mirMeta))
            this.constVarMap.set(mirMeta,new Constant(mirMeta.name))
        return this.constVarMap.get(mirMeta)!;
    }
}