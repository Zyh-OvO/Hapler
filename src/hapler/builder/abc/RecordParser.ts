import Logger, { LOG_MODULE_TYPE } from '../../../utils/logger';
import { AbcModule } from '../../model/abc/AbcModule';

const logger = Logger.getLogger(LOG_MODULE_TYPE.HAPLER, 'RecordParser');

export class Record {
    id: number;
    name: string;
    params_num: number;
    conflict: boolean;
    body_prensence: string;

    constructor(id: number, name: string, params_num: number, conflict: boolean, body_prensence: string) {
        this.id = id;
        this.name = name;
        this.params_num = params_num;
        this.conflict = conflict;
        this.body_prensence = body_prensence;
    }
}

export class RecordParser {
    parseRecord(obj: any) {
        logger.debug(obj['name']);
        if (!obj['name'].startsWith('_') && !obj['name'].startsWith('@')) {
            let module_ = new AbcModule(obj['id'], obj['name'], obj['params_num'], obj['conflict'], obj['body_presence']);
            module_.setModuleRecordIdx(obj['field_list']['moduleRecordIdx']);
            // this.abcProj.modules.set(module_.name, module_);
        }
    }
}