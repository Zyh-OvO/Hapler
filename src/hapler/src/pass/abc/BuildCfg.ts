import { AbcFunc } from "../../abc/AbcFunc";
import { ArkOp } from "../../abc/ArkOp";
import { Config, Pass } from "../../core/Pass";

export class BuildCfg implements Pass<AbcFunc> {
    constructor() { }
    get name(): string {
        throw new Error("Method not implemented.");
    }
    setConfig(config: Config): void {
    }
    run(func: AbcFunc) {
        for (let block of func.blocks) {
            let inst = block.last()
            switch (inst.op) {
                case ArkOp.JMP: {
                    let label = inst.ids[0];
                    let target = func.blockOf(label)
                    // connect block to target

                }
            }

        }
    }
}