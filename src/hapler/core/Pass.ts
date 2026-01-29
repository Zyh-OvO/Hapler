export interface Pass<T, Arg = void, Ret = void, Ctx = void> {
    get name(): string;

    run(obj: T, arg: Arg): Ret;

    pipe(obj: T, ctx: Ctx): void;
}