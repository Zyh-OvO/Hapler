import { MirFunc } from "../../../model/mir/MirFunc";
import { MirFuncPass, MirFuncCtx } from "../FuncPass";
import { VisitMirFunc } from '../../../common/mir/VisitMirFunc';
import { MirCopy, MirDefClass, MirLexVar, MirVar } from '../../../model/mir/Mir';
import Logger, { LOG_MODULE_TYPE } from '../../../../utils/logger';

const logger = Logger.getLogger(LOG_MODULE_TYPE.HAPLER, 'EnvNaming');

export class EnvNaming implements MirFuncPass {
    get name(): string {
        return "replace env var to class";
    }

    run(t: MirFunc): void {
        if (!t.isEntry) {
            return;
        }
        const doms: [MirDefClass, MirCopy, MirVar][] = [];
        VisitMirFunc.visitAll(t, (s) => {
            if (s instanceof MirDefClass) {
                const name = s.mirClass.name;
                for (let u of s.userList()) {
                    if (u instanceof MirCopy && u.from() === s && u.to() instanceof MirLexVar) {
                        let uv = u.to();
                        let dom = true;
                        for (let ut of uv.userList()) {
                            if (ut instanceof MirCopy) {
                                if (u.from() !== s) {
                                    dom = false;
                                }
                            }
                        }
                        if (dom) {
                            logger.info(`dom class ${name}`);
                            doms.push([s, u, uv]);
                        }
                    }
                }
            }
        });
        for (const [cls, cp, v] of doms) {
            logger.info(`dom cp ${cls.mirClass.name}`);
            v.replaceUsers(cls);
            cp.delete();
        }
    }

    pipe(obj: MirFunc, ctx: MirFuncCtx): void {
        this.run(obj);
    }
}