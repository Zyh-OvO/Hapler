import { MirFunc } from "../../../model/mir/MirFunc";
import { MirFuncPass, MirFuncCtx } from "../FuncPass";
import { VisitMirFunc } from '../../../common/mir/VisitMirFunc';
import { MirContext, MirCopy, MirDefClass, MirLexVar, MirStmt } from '../../../model/mir/Mir';
import { MirContextSymbol } from '../../../model/mir/MirOp';
import Logger, { LOG_MODULE_TYPE } from '../../../../utils/logger';

const logger = Logger.getLogger(LOG_MODULE_TYPE.HAPLER, 'EnvNaming');

interface LexAliasReplacement<T extends MirStmt> {
    source: T;
    copyStmt: MirCopy;
    aliasVar: MirLexVar;
}

export class EnvNaming implements MirFuncPass {
    get name(): string {
        return "replace env var aliases";
    }

    run(func: MirFunc): void {
        const classReplacements: LexAliasReplacement<MirDefClass>[] = [];
        const thisReplacements: LexAliasReplacement<MirContext>[] = [];
        VisitMirFunc.visitAll(func, (stmt) => {
            if (func.isEntry && stmt instanceof MirDefClass) {
                this.collectLexAliasReplacements(stmt, classReplacements);
            } else if (stmt instanceof MirContext && stmt.symbol === MirContextSymbol.This) {
                this.collectLexAliasReplacements(stmt, thisReplacements);
            }
        });

        this.applyLexAliasReplacements(classReplacements, (source) => source.mirClass.name);
        this.applyLexAliasReplacements(thisReplacements, (source) => source.name);
    }

    private collectLexAliasReplacements<T extends MirStmt>(
        source: T,
        replacements: LexAliasReplacement<T>[]
    ): void {
        for (const userStmt of source.userList()) {
            if (!(userStmt instanceof MirCopy) || userStmt.from() !== source) {
                continue;
            }
            const aliasVar = userStmt.to();
            if (!(aliasVar instanceof MirLexVar)) {
                continue;
            }
            if (this.canReplaceLexAlias(source, userStmt, aliasVar)) {
                replacements.push({ source, copyStmt: userStmt, aliasVar });
            }
        }
    }

    private canReplaceLexAlias<T extends MirStmt>(
        source: T,
        copyStmt: MirCopy,
        aliasVar: MirLexVar
    ): boolean {
        for (const aliasUser of aliasVar.userList()) {
            if (aliasUser instanceof MirCopy) {
                if (copyStmt.from() !== source) {
                    return false;
                }
            }
        }
        return true;
    }

    private applyLexAliasReplacements<T extends MirStmt>(
        replacements: LexAliasReplacement<T>[],
        sourceName: (source: T) => string
    ): void {
        for (const { source, copyStmt, aliasVar } of replacements) {
            logger.info(`replace env alias ${aliasVar.name} with ${sourceName(source)}`);
            aliasVar.replaceUsers(source);
            copyStmt.delete();
        }
    }

    pipe(obj: MirFunc, ctx: MirFuncCtx): void {
        this.run(obj);
    }
}
