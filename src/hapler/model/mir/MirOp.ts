export enum MirBinOp {
    // normal
    Add = "+",
    Sub = "-",
    Mul = "*",
    Div = "/",
    Mod = "%",
    And = "&",
    Or = "|",
    Xor = "^",
    Shl = "<<",
    Shr = ">>>",
    Ashr = ">>",
    Exp = "**",
    // relational
    Less = "<",
    LessEq = "<=",
    Greater = ">",
    GreaterEq = ">=",
    Eq = "==",
    StrictEq = "===",
    NotEq = "!=",
    StrictNotEq = "!==",
    // other
    IsIn = "in",
    InstanceOf = "instanceof",
    Delete = "delete",
}

export enum MirUniOp {
    Not = "!", // !
    TypeOf = "typeof", // typeof
    Neg = "-", // -
    Spread = "...", // ...
}

export enum MirInstinctOp {
    // bool
    IsFalse,
    IsTrue,
    // object operation
    CreateObjectWithExcludedKeys,
    CopyDataProperties,
    ToPropertyKey,
    GetTemplateObject,
    CreatePrivateProperty,
    DefinePrivateProperty,
    // array operation
    StArraySpread,
    // async await
    AsyncFunctionEnter,
    AsyncFunctionResolve,
    AsyncFunctionReject,
    AwaitExpression,
    NotifyConcurrentResult,
    // iter operation
    ForInNext,
    ForInIter,
    ForOfIter,
    ForOfClose,
    AsyncForOfIter,
    CreateIterResultObject,
    // generator
    CreateAsyncGeneratorObj,
    AsyncGeneratorResolve,
    AsyncGeneratorReject,
    CreateGeneratorObj,
    GeneratorResume,
    GetResumeMode,
    SetGeneratorState,
    GeneratorSuspend,
    // call
    SuperCallThis,
    SuperCall,
    SuperCallSpread,
    ImportCall,
    // others
    GetModuleNamespace,
    SetFuncName,
}

export enum MirContextSymbol {
    FunctionObject = "FunctionObject",
    NewTarget = "NewTarget",
    This = "this",
    Super = "super",
    Arguments = "arguments",
    RestArgs = "restArgs",
}