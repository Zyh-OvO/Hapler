import { ArkClass, ClassCategory } from '../../../core/model/ArkClass';
import { ClassSignature } from '../../../core/model/ArkSignature';
import {
    MirDefClass,
    MirGet,
    MirImportVar,
    MirLexVar,
    MirMeta,
    MirObject,
    MirStmt,
    MirStr,
    MirVar,
} from '../../model/mir/Mir';
import { MirClass, MirMethodType } from '../../model/mir/MirClass';
import { DebugAsserts } from '../../utils/DebugAsserts';
import { ArkFieldBuilder, ArkObjFieldBuilder } from './ArkFieldBuilder';
import { ArkFileBuilder } from './ArkFileBuilder';
import { ArkACConstructorBuilder, ArkInstInitMethodBuilder, ArkMethodBuilder } from './ArkMethodBuilder';
import { STATIC_INIT_METHOD_NAME } from '../../../core/common/Const';

export abstract class AbstractArkClassBuilder {
    arkFileBuilder: ArkFileBuilder;
    arkClass: ArkClass;

    constructor(arkFileBuilder: ArkFileBuilder) {
        this.arkFileBuilder = arkFileBuilder;
        this.arkClass = new ArkClass();
        this.arkClass.setDeclaringArkFile(arkFileBuilder.arkFile);
    }
}

export class ArkClassBuilder extends AbstractArkClassBuilder {
    private mirClass: MirClass;

    constructor(arkFileBuilder: ArkFileBuilder, mirDefClass: MirDefClass) {
        super(arkFileBuilder);
        this.mirClass = mirDefClass.mirClass;
        this.arkFileBuilder.mirClass2ArkClass.set(this.mirClass, this.arkClass);
        this.arkClass.setCategory(ClassCategory.CLASS);
        this.arkClass.setSignature(new ClassSignature(this.mirClassName2ArkClassName(this.mirClass.name), arkFileBuilder.arkFile.getFileSignature()));
        this.addHeritageClassName(mirDefClass.parentClass());
    }

    private addHeritageClassName(mirStmt: MirStmt) {
        let name = '';
        if (mirStmt instanceof MirDefClass) {
            name = this.mirClassName2ArkClassName(mirStmt.mirClass.name);
        } else if (mirStmt === MirMeta.HOLE) {
            // do nothing
        } else if (mirStmt instanceof MirMeta) {
            // do nothing
        } else if (mirStmt instanceof MirVar) {
            name = mirStmt.name;
        } else if (mirStmt instanceof MirLexVar) {
            name = mirStmt.name;
        } else if (mirStmt instanceof MirGet) {
            if (mirStmt.key() instanceof MirStr) {
                name = (mirStmt.key() as MirStr).value;
            }
        } else {
            DebugAsserts.assert(false, `ArkClassBuilder:addHeritageClassName: unexpected mirStmt type ${mirStmt.constructor.name}`);
        }
        if (name) {
            this.arkClass.addHeritageClassName(name);
        }
    }

    private getClassName(stmt: MirGet): string {
        let name = '';
        let key = stmt.key();
        if (key instanceof MirStr) {
            let obj = stmt.obj();
            if (obj instanceof MirGet) {
                let pre = this.getClassName(obj);
                if (pre) {
                    name = `${pre}.${key.value}`;
                }
            } else if (obj instanceof MirImportVar) {
                name = `${obj.name}.${key.value}`;
            }
        }
        return name;
    }

    private mirClassName2ArkClassName(mirClassName: string): string {
        return mirClassName.replace(/.*\./, '');
    }

    build(): ArkClass {
        for (let instField of this.mirClass.instFields) {
            let builder = new ArkFieldBuilder(this.arkFileBuilder, this, instField, false);
            this.arkClass.addField(builder.build());
        }
        for (let statField of this.mirClass.statFields) {
            let builder = new ArkFieldBuilder(this.arkFileBuilder, this, statField, true);
            this.arkClass.addField(builder.build());
        }

        let builder = new ArkMethodBuilder(this.arkFileBuilder, this.mirClass.ctor, false, undefined, this, MirMethodType.Ctor);
        builder.build();
        for (let instMethod of this.mirClass.instMethods) {
            let builder = new ArkMethodBuilder(this.arkFileBuilder, instMethod.func, false, undefined, this, instMethod.methodType);
            builder.build();
        }
        for (let statMethod of this.mirClass.statMethods) {
            let builder = new ArkMethodBuilder(this.arkFileBuilder, statMethod.func, true, undefined, this, statMethod.methodType);
            let arkMethod = builder.build();
            if (arkMethod.getName() === STATIC_INIT_METHOD_NAME) {
                this.arkClass.setStaticInitMethod(arkMethod);
            }
        }
        return this.arkClass;
    }
}

export class ArkObjClassBuilder extends AbstractArkClassBuilder {
    mirObject: MirObject;

    constructor(arkFileBuilder: ArkFileBuilder, mirObject: MirObject) {
        super(arkFileBuilder);
        this.mirObject = mirObject;
        this.arkClass.setCategory(ClassCategory.OBJECT);
        this.arkClass.setSignature(new ClassSignature(`%AC${arkFileBuilder.arkFile.getAnonymousClassNumber()}`, arkFileBuilder.arkFile.getFileSignature()));
    }

    build(): ArkClass {
        for (let propName of this.mirObject.keys()) {
            let builder = new ArkObjFieldBuilder(this.arkFileBuilder, this, propName);
            this.arkClass.addField(builder.build());
        }
        const instInitMethod = new ArkInstInitMethodBuilder(this.arkFileBuilder, false, this).build();
        this.arkClass.setInstanceInitMethod(instInitMethod);
        this.arkClass.addMethod(instInitMethod);
        this.arkClass.addMethod(new ArkACConstructorBuilder(this.arkFileBuilder, false, this).build());
        return this.arkClass;
    }
}
