import * as fs from 'fs';
import { AbcProj } from '../../abc/AbcProj';
import { AbcFunc } from '../../abc/AbcFunc';
import { AbcInst } from '../../abc/AbcInst';
import { ArkOpHelper } from '../../abc/ArkOp';
import { AbcBlock } from '../../abc/AbcBlock';
export class JsonParser {
    jsdata: any;
    arkProj: AbcProj;
    constructor(jsdata: any) {
        this.jsdata = jsdata;
        this.arkProj = new AbcProj();
    }

    static fromPath(path: string): AbcProj {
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
        let func = new AbcFunc(obj["name"], obj["sign"]);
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
        for (let trap_ of obj["try_catch"]) {
            const blocks = func.body.blocks;

            let tries: AbcBlock[] = [];
            let tryAdding = false;
            for (let i = 0; i < blocks.length; i++) {
                if (blocks[i].label === trap_["try_begin_label"]) {
                    tryAdding = true;
                }
                if (tryAdding && blocks[i].label !== trap_["try_end_label"]) {
                    tries.push(blocks[i]);
                }
                if (blocks[i].label === trap_["try_end_label"]) {
                    break;
                }
            }
            
            let catches: AbcBlock[] = [];
            let catchAdding = false;
            for (let i = 0; i < blocks.length; i++) {
                if (blocks[i].label === trap_["catch_begin_label"]) {
                    catchAdding = true;
                }
                if (catchAdding && blocks[i].label !== trap_["catch_end_label"]) {
                    catches.push(blocks[i]);
                }
                if (blocks[i].label === trap_["catch_end_label"]) {
                    break;
                }
            }

            func.body.addTrap(trap_["exception_record"], tries, catches);
        }
        let exit = func.block("exit");
        this.arkProj.funcs.set(func.sign,func);
    }

    parseInst(obj: any): AbcInst {
        let inst = new AbcInst(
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