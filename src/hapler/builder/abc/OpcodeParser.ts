import fs from 'fs';
import { ArkOpHelper } from '../../model/abc/AbcOp';

export class OpcodeParser {
    static fromPath(opcodePath: string) {
        const records = OpcodeParser.readOpcodesFromPath(opcodePath);
        OpcodeParser.fromOpcodes(records);
    }

    static async fromPathAsync(opcodePath: string): Promise<void> {
        const records = await OpcodeParser.readOpcodesFromPathAsync(opcodePath);
        OpcodeParser.fromOpcodes(records);
    }

    static readOpcodesFromPath(opcodePath: string): string[] {
        return JSON.parse(fs.readFileSync(opcodePath, 'utf8'));
    }

    static async readOpcodesFromPathAsync(opcodePath: string): Promise<string[]> {
        return JSON.parse(await fs.promises.readFile(opcodePath, 'utf8'));
    }

    static fromOpcodes(records: string[]): void {
        ArkOpHelper.init(records);
    }
}
