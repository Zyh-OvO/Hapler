export class Hapler {
    // srcDir: the output dir of dumper
    static from(tgtDir:string,name:string){
        let codes = `${tgtDir}/${name}/codes`;
        let opcode = `${tgtDir}/${name}/${name}_compact_opcode`;
        let records = `${tgtDir}/${name}/${name}_compact_records`;
        let literals = `${tgtDir}/${name}/${name}_compact_literals`;
    }
}