export interface Pass<T, Arg = void, Ret = void, Ctx = void> {
    get name(): string;

    run(obj: T, arg: Arg): Ret;

    // pip(obj: T, ctx: Ctx): void;
}