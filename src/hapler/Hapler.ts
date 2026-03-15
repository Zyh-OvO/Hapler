import { AbcBuilder } from './builder/abc/AbcBuilder';
import { MirBuilder } from './builder/mir/MirBuilder';
import { ArkBuilder } from './builder/arkir/ArkBuilder';
import { Scene } from '../Scene';

export class Hapler {
    // tgtDir: the output dir of dumper
    static from(tgtDir: string, name: string): Scene {
        let codes = `${tgtDir}/${name}/codes`;
        let opcode = `${tgtDir}/${name}/${name}_compact_opcode`;
        let records = `${tgtDir}/${name}/${name}_compact_records`;
        let literals = `${tgtDir}/${name}/${name}_compact_literals`;

        const abc = new AbcBuilder();
        const abcProj = abc.build(opcode, codes, records, literals);
        const mir = new MirBuilder(abcProj);
        const mirProj = mir.build();
        const ark = new ArkBuilder();
        const scene = ark.fromProject(mirProj);
        return scene;
    }
}