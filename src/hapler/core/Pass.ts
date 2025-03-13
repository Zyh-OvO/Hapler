export interface Pass<T, Arg = void, Ret = void> {
    get name(): string;
    run(obj: T, arg: Arg): Ret;
}