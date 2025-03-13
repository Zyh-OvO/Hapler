import { Trap } from "../../core/CFG";
import { AbcBlock } from "./AbcBlock";
export class AbcTrap implements Trap<AbcBlock> {
    exception: string;
    tries: AbcBlock[];
    catches: AbcBlock[];
    constructor(
        exception: string,
        tries: AbcBlock[],
        catches: AbcBlock[]
    ) {
        this.exception = exception;
        this.tries = tries;
        this.catches = catches;
    }
}