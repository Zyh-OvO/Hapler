export abstract class Config { }

export interface Pass<T> {
    get name(): string,
    run(t: T): void,
}