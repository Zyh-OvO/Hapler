import * as fs from 'fs';
import { ArkProj } from '../core/AbcProj';
import { ArkMethod } from '../core/AbcFunc';
import { ArkInst } from '../core/AbcInst';
import { ArkOpHelper } from '../core/ArkOp';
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
        let func = new ArkMethod(obj["name"], obj["sign"]);
        for (let inst of obj["instructions"]) {
            func.append(this.parseInst(inst));
        }
    }

    parseInst(obj: any): ArkInst {
        let inst = new ArkInst(
            ArkOpHelper.fromIndex(obj["opcode"]),
            obj["imms"],
            obj["regs"],
            obj["ids"],
            obj["flags"]);
        console.log(inst)
        return inst
    }

    parseRecords() {
        for (let m of this.jsdata["records"]) {
            console.log(m["name"])
        }
    }
}