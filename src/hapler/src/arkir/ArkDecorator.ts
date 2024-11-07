export abstract class ArkDecorator {
    // Indicated type in decorator
    // e.g. @Type(() => TestA)
    //  type = 'TestA'
    private type: string;

    constructor(t: string) {
        this.type = t;
    }

    public getType(): string {
        return this.type;
    }

    public setType(value: string): void {
        this.type = value;
    }
}

class TypeDecorator extends ArkDecorator {
    private option: ArkOption | undefined

    constructor(t: string, option: ArkOption | undefined) {
        super(t)
        this.option = option
    }

    public getOption(): ArkOption {
        return this.option!
    }

    public setOption(option: ArkOption): void {
        this.option = option
    }
}

class ExposeDecorator extends ArkDecorator {
    private option: ArkCommonOption
    
    constructor(t: string, option: ArkCommonOption) {
        super(t)
        this.option = option
    }

    public getOption(): ArkCommonOption {
        return this.option
    }

    public setOption(option: ArkCommonOption): void {
        this.option = option
    }
}

class ExcludeDecorator extends ArkDecorator {
    constructor(t: string) {
        super(t)
    }
}

class TransformDecorator extends ArkDecorator {
    private anonymousMethod: string
    private options: ArkCommonOption

    constructor(t: string, content: string, option: ArkCommonOption) {
        super(t)
        const regex = /Transform\(([^,]+),\s*({[^}]+})\)/;
        const match = content.match(regex);

        if (match) {
            const anonymousFunction = match[1];
            this.anonymousMethod = anonymousFunction
        }
        this.options = option
    }

    public setAnonymousMethod(method: string) {
        this.anonymousMethod = method
    }

    public getAnonymousMethod(): string {
        return this.anonymousMethod
    }

    public getOptions(): ArkCommonOption {
        return this.options
    }
}

class UnclearDecorator extends ArkDecorator {
    constructor(t: string) {
        super(t)
    }
}

/**
 * decorator options
 */
type SubDiscriminatorType = {
    name: string | number,
    value: ArkClass
}
abstract class ArkOption {

}

class ArkDiscriminator extends ArkOption {
    private property: string
    private subTypes: SubDiscriminatorType[]

    constructor(property: string, subTypes: SubDiscriminatorType[]) {
        super()
        this.property = property
        this.subTypes = subTypes
    }

    public getProperty() {
        return this.property
    }

    public getSubTypes() {
        return this.subTypes
    }
}

class ArkCommonOption extends ArkOption {
    private options: Map<string, boolean | string>

    constructor(jsonBody: any) {
        super()
        this.options = new Map()

        Object.keys(jsonBody).forEach((key) => {
            if (!this.options.has(key)) {
                let value = jsonBody[key]
                if (value === 'true') {
                    value = true
                } else if (value === 'false') {
                    value = false
                }
                this.options.set(key, value)
            }
        })
    }

    public getOptions(): Map<string, boolean | string> {
        return this.options
    }
}