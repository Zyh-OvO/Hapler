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
}

export enum MirUniOp {
    Not,
    TypeOf,
}

export enum MirInstinctOp {
    IsFalse,
    isTrue,
    IsIn,
    InstanceOf,
    ForInNext,
    ForInIter,
    ForOfIter,
    ForOfClose,
    SuperCall,
    GetTemplateObject,
    GetModuleNamespace,
    CreateIterResultObject,
    CreateGeneratorObj,
    CreateObjectWithExcludedKeys,
}

export enum MirContextName {
    FunctionObject,
    NewTarget,
    This,
    Super,
    Arguments,
}