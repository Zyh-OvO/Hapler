import { BlockRegs } from "../../builder/mir/Abc2Mir";
import { Config, Pass } from "../../core/Pass";
import { ArkBlock } from "../../mir/ArkBlock";
import { ArkFunc } from "../../mir/ArkFunc";

export class ReachDef implements Pass<ArkFunc>{
    get name(): string {
        return "detach local used stmts";
    }
    setConfig(config: Config): void {
        // ignore, no config
    }

    getBlock(reg:BlockRegs):ArkBlock{
        return new ArkBlock("");
    }

    run(t: ArkFunc): void {
        // inputs
        let regs:BlockRegs[] = [];

        for (let reg of regs){
            
        }
    }
}