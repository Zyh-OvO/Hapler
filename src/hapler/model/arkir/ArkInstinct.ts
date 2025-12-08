import { MirMeta } from '../mir/Mir';
import Logger, { LOG_MODULE_TYPE } from '../../../utils/logger';
import { Constant } from '../../../core/base/Constant';
import { StringType, UnknownType } from '../../../core/base/Type';
import { UNKNOWN_PROJECT_NAME } from '../../../core/common/Const';
import { ArkClass, ClassCategory } from '../../../core/model/ArkClass';
import { ArkFile, Language } from '../../../core/model/ArkFile';
import { FileSignature, ClassSignature, MethodSignature, MethodSubSignature } from '../../../core/model/ArkSignature';
import { Scene } from '../../../Scene';
import { ValueUtil } from '../../../core/common/ValueUtil';

const logger = Logger.getLogger(LOG_MODULE_TYPE.HAPLER, 'ArkInstinct');

export class ArkInstinct {
    public static readonly fileName: string = 'Ark';
    public static readonly clsName: string = 'ArkInstinct';
    public static readonly DYNAMIC_NEW: string = 'dynamicNew';
    public static readonly DYNAMIC_DELETE: string = 'dynamicDelete';
    private static intance?: ArkInstinct;
    private arkFile_: ArkFile;
    private arkCls_: ArkClass;
    private constVarMap: Map<MirMeta, Constant> = new Map();
    private constructor(arkFile_: ArkFile, arkCls_: ArkClass) {
        this.arkFile_ = arkFile_;
        this.arkCls_ = arkCls_;
    }

    static init(scene: Scene) {
        scene.setFile(ArkInstinct.getFile());
    }

    static getInstance(): ArkInstinct {
        if (!ArkInstinct.intance) {
            let file = new ArkFile(Language.TYPESCRIPT);
            file.setFileSignature(new FileSignature(UNKNOWN_PROJECT_NAME, ArkInstinct.fileName));
            let cls = new ArkClass();
            cls.setSignature(new ClassSignature(ArkInstinct.clsName, file.getFileSignature()));
            cls.setCategory(ClassCategory.CLASS);
            file.addArkClass(cls);
            ArkInstinct.intance = new ArkInstinct(file, cls);
        }
        return ArkInstinct.intance;
    }

    static getFile(): ArkFile {
        return ArkInstinct.getInstance().arkFile_;
    }

    static getClass(): ArkClass {
        return ArkInstinct.getInstance().arkCls_;
    }

    static getMethodSignature(name: string): MethodSignature {
        let cls = ArkInstinct.getClass();
        let methodSig = new MethodSignature(cls.getSignature(), new MethodSubSignature(name, [], UnknownType.getInstance()));
        return methodSig;
    }

    static getMeta(meta: MirMeta): Constant | undefined {
        switch (meta) {
            case MirMeta.FALSE:
                return ValueUtil.getBooleanConstant(false);
            case MirMeta.TRUE:
                return ValueUtil.getBooleanConstant(true);
            case MirMeta.UNDEFINED:
                return ValueUtil.getUndefinedConst();
            case MirMeta.NULL:
                return ValueUtil.getNullConstant();
            case MirMeta.NAN:
                return ValueUtil.getOrCreateNumberConst(NaN);
            case MirMeta.INFINITY:
                return ValueUtil.getOrCreateNumberConst(Infinity);
            default:
                return ArkInstinct.getAbcMeta(meta);
        }
        return undefined;
    }

    static getAbcMeta(mirMeta: MirMeta): Constant | undefined {
        let instance = ArkInstinct.getInstance();
        switch (mirMeta) {
            case MirMeta.HOLE:
            case MirMeta.GLOBAL:
                return instance.getOrInitConstVar(mirMeta);
            default:
                logger.warn(`unknown meta ${mirMeta.name}`);
        }
        return undefined;
    }

    getOrInitConstVar(mirMeta: MirMeta): Constant {
        if (!this.constVarMap.has(mirMeta)) {
            this.constVarMap.set(mirMeta, new Constant(mirMeta.name, StringType.getInstance()));
        }
        return this.constVarMap.get(mirMeta)!;
    }
}
