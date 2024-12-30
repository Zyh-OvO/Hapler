export enum MirBinOp {
    Add,
    Sub,
    Mul,
    Div,
    Mod,
    Less,
    LessEq,
    Greater,
    GreaterEq,
    Eq,
    StrictEq,
    NotEq,
    StrictNotEq,
    And,
    Or,
    Xor,
    Shl,
    Shr,
    Ashr,
    Exp,
    IsIn,
    InstanceOf,
    Delete,
}

export enum MirUniOp {
    Not,
    TypeOf,
    Neg,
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
    // iter operation
    ForInNext,
    ForInIter,
    ForOfIter,
    ForOfClose,
    CreateIterResultObject,
    // async await
    CreateAsyncGeneratorObj,
    AsyncGeneratorResolve,
    AsyncGeneratorReject,
    AwaitExpression,
    AsyncFunctionResolve,
    AsyncFunctionReject,
    AsyncFunctionEnter,
    GetAsyncIter,
    NotifyConcurrentResult,
    // generator
    CreateGeneratorObj,
    GeneratorResume,
    GetResumeMode,
    SetGeneratorState,
    GeneratorSuspend,
    // call
    SuperCallThis,
    SuperCall,
    ImportCall,
    // others
    GetModuleNamespace,
    SetFuncName,
}

export enum MirContextName {
    FunctionObject,
    NewTarget,
    This,
    Super,
    Arguments,
    RestArgs,
}