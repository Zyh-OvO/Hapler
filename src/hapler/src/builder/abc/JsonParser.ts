import * as fs from 'fs';
import { AbcProj } from '../../abc/AbcProj';
import { AbcFunc } from '../../abc/AbcFunc';
import { AbcInst } from '../../abc/AbcInst';
import { AbcOp, ArkOpHelper } from '../../abc/AbcOp';
import { AbcBlock } from '../../abc/AbcBlock';
import { AbcFlags } from '../../abc/AbcFlags';
import Logger, { LOG_LEVEL, LOG_MODULE_TYPE } from '../../utils/logger';

const logPath = 'out/Abc2ArkIR.log';
const logger = Logger.getLogger(LOG_MODULE_TYPE.ABC2ARKIR, 'Abc2ArkIRTest');
Logger.configure(logPath, LOG_LEVEL.DEBUG, LOG_LEVEL.DEBUG);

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
        logger.info(obj["name"]);
        // console.log(obj["name"])
        let func = new AbcFunc(obj["name"], obj["sign"], obj["id"], obj["params_num"], obj["regs_num"]);
        let entry = func.block("entry");
        let block = func.block("block0");
        for (let [index, inst] of obj["instructions"].entries()) {
            let label: string = inst["label"];
            if (label) {
                logger.info(label);
                // console.log(label)
                block = func.block(label);
            }
            let abcInst = this.parseInst(inst);
            block.append(abcInst);
            if (index < obj["instructions"].length - 1 && 
                !obj["instructions"][index + 1]["label"] && 
                (abcInst.hasFlag(AbcFlags.JUMP) || abcInst.hasFlag(AbcFlags.COND) || abcInst.hasFlag(AbcFlags.RETURN) || abcInst.hasFlag(AbcFlags.THROWING))) {
                const newBlockLabel = `label_${index}`;
                logger.info(`label_${index}`);
                // console.log(`label_${index}`)
                block = func.block(newBlockLabel);
            }
        }
        for (let trap_ of obj["try_catch"]) {
            const blocks = func.body.blocks;

            let tries: AbcBlock[] = this.getBlockSection(blocks, trap_["try_begin_label"], trap_["try_end_label"]);
            let catches: AbcBlock[] = this.getBlockSection(blocks, trap_["catch_begin_label"], trap_["catch_end_label"]);

            func.body.addTrap(trap_["exception_record"], tries, catches);
        }
        let exit = func.block("exit");
        this.arkProj.funcs.set(func.sign,func);
    }

    getBlockSection(blocks:AbcBlock[], startLabel:string, endLabel:string): AbcBlock[]{
        let ret: AbcBlock[] = [];
        let adding = false;
        for (let i = 0; i < blocks.length; i++) {
            if (blocks[i].label === startLabel) {
                adding = true;
            }
            if (adding && blocks[i].label !== endLabel) {
                ret.push(blocks[i]);
            }
            if (blocks[i].label === endLabel) {
                break;
            }
        }
        return ret;
    }

    parseInst(obj: any): AbcInst {
        let inst = new AbcInst(
            ArkOpHelper.fromIndex(obj["opcode"]),
            obj["imms"],
            obj["regs"],
            obj["ids"],
            obj["flag"]);
        // console.log(inst);
        return inst
    }

    parseRecords() {
        for (let m of this.jsdata["records"]) {
            // console.log(m["name"])
        }
    }
}