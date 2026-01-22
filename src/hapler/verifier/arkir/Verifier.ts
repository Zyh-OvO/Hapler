import { ClassValidator, FileValidator, MethodValidator, SceneSummary, SummaryReporter } from '../../../pass/validators/Validator';
import { ArkMethod } from '../../../core/model/ArkMethod';
import { ArkClass } from '../../../core/model/ArkClass';
import { ArkFile } from '../../../core/model/ArkFile';
import { Scene } from '../../../Scene';
import Logger, { LOG_MODULE_TYPE } from '../../../utils/logger';
import { ScenePassMgr } from '../../../pass/ScenePassMgr';
import { ArkVerifier } from './Values';
import { DEFAULT_ARK_CLASS_NAME, DEFAULT_ARK_METHOD_NAME } from '../../../core/common/Const';


const logger = Logger.getLogger(LOG_MODULE_TYPE.HAPLER, 'ArkVerifier');

export class SceneVerifier {
    private mgr: ScenePassMgr = new ScenePassMgr({
        passes: {
            file: [ArkFileVerifier],
            klass: [ArkClassVerifier],
            method: [ArkMethodVerifier],
        },
        dispatcher: ArkVerifier,
    });

    validate(scene: Scene): SceneSummary {
        let summary = new SceneSummary();
        this.mgr.sceneContext().set(SceneSummary, summary);
        this.mgr.run(scene);
        logger.info('validate');
        return this.mgr.sceneContext().remove(SceneSummary)!;
    }
}

export class ArkMethodVerifier extends MethodValidator {
    validate(mtd: ArkMethod, ctx: SummaryReporter): void {
        if (!mtd.getDeclaringArkClass().getMethods(true).includes(mtd)) {
            ctx.error(`declare class error`);
        }
        mtd.getCfg()?.getBlocks().forEach((b) => {
            if (b.getStmts().length === 0) {
                ctx.error(`block ${b.getId()} is empty`);
            }
        });
    }
}

export class ArkClassVerifier extends ClassValidator {
    validate(cls: ArkClass, ctx: SummaryReporter): void {
        if (cls.getName() === DEFAULT_ARK_CLASS_NAME) {
            const mtds = cls.getMethods(true);
            if (mtds.length === 0 || mtds[0].getName() !== DEFAULT_ARK_METHOD_NAME) {
                ctx.error(`default method must be the first`);
            }
        }
    }
}

export class ArkFileVerifier extends FileValidator {
    validate(file: ArkFile, ctx: SummaryReporter): void {
        logger.info(`validate file ${file.getName()}`);
    }
}