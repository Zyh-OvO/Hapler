import * as fs from 'fs';
import { ArkProj } from '../../abc/AbcProj';
import { ArkFunc } from '../../abc/AbcFunc';
import { ArkInst } from '../../abc/AbcInst';
import { ArkOpHelper } from '../../abc/ArkOp';
import { AbcBlock } from '../../abc/AbcBlock';
export class JsonParser {
    jsdata: any;
    arkProj: ArkProj;
    constructor(jsdata: any) {
        this.jsdata = jsdata;
        this.arkProj = new ArkProj();
    }

    static fromJson(path: string): ArkProj {
        let data = fs.readFileSync(path, "utf8");
        let panda = JSON.parse(data);
        let parse = new JsonParser(panda);
        parse.parse();
        return parse.arkProj;
    }

    parse() {
        this.parseRecords();
        this.parseFunctions();
    }

    parseFunctions() {
        for (let m of this.jsdata["functions"]) {
            this.parseFunction(m)
        }
    }

    parseFunction(obj: any) {
        console.log(obj["name"])
        let func = new ArkFunc(obj["name"], obj["sign"]);
        let entry = func.block("entry");
        let block = func.block("block0");
        for (let inst of obj["instructions"]) {
            let label: string = inst["label"];
            if (label) {
                console.log(label)
                block = func.block(label);
            }
            block.append(this.parseInst(inst));
        }
        let exit = func.block("exit");
    }

    parseInst(obj: any): ArkInst {
        let inst = new ArkInst(
            ArkOpHelper.fromIndex(obj["opcode"]),
            obj["imms"],
            obj["regs"],
            obj["ids"],
            obj["flags"]);
        // console.log(inst);
        return inst
    }

    parseRecords() {
        for (let m of this.jsdata["records"]) {
            console.log(m["name"])
        }
    }
}