export abstract class Config {
    protected static DEFAUT: Config;
    static default(): Config {
        return Config.DEFAUT
    }
}

export interface Pass<T,V=void> {
    get name(): string,
    setConfig(config: Config): void,
    run(t: T): V,
}