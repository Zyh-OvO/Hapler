import { AbcBuilder } from './builder/abc/AbcBuilder';
import { MirBuilder } from './builder/mir/MirBuilder';
import { ArkBuilder } from './builder/arkir/ArkBuilder';
import { Scene } from '../Scene';
import { SceneConfig, SceneOptions } from '../Config';

export class Hapler {
    // tgtDir: the output dir of dumper
    static from(tgtDir: string, name: string, config?:SceneConfig, options?: SceneOptions): Scene {
        let codes = `${tgtDir}/${name}/codes`;
        let opcode = `${tgtDir}/${name}/${name}_compact_opcode.json`;
        let records = `${tgtDir}/${name}/${name}_compact_records.json`;
        let literals = `${tgtDir}/${name}/${name}_compact_literal.json`;

        const abc = new AbcBuilder();
        const abcProj = abc.build(opcode, codes, records, literals);
        const mir = new MirBuilder(abcProj);
        const mirProj = mir.build();
        const ark = new ArkBuilder(config,options);
        const scene = ark.fromProject(mirProj);
        return scene;
    }
}