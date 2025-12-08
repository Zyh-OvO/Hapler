import fs from 'fs';
import { ArkOpHelper } from '../../model/abc/AbcOp';

export class OpcodeParser {
    static fromPath(opcodePath: string) {
        let records: string[] = JSON.parse(fs.readFileSync(opcodePath, 'utf8'));
        ArkOpHelper.init(records);
    }
}