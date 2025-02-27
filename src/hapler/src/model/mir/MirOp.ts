import { Asserts } from "../../utils/Asserts";

export enum MirBinOp {
    // normal
    Add,
    Sub,
    Mul,
    Div,
    Mod,
    And,
    Or,
    Xor,
    Shl,
    Shr,
    Ashr,
    Exp,
    // relational
    Less,
    LessEq,
    Greater,
    GreaterEq,
    Eq,
    StrictEq,
    NotEq,
    StrictNotEq,
    // other
    IsIn,
    InstanceOf,
    Delete,
}

export function binOpString(op: MirBinOp): string {
    // todo
    return "";
}

export enum MirUniOp {
    Not, // !
    TypeOf, // typeof
    Neg, // -
    Spread, // ...
}

export function uniOpString(op: MirUniOp): string {
    switch (op) {
        case MirUniOp.Not:
            return "!";
        case MirUniOp.TypeOf:
            return "typeof";
        case MirUniOp.Neg:
            return "-";
        case MirUniOp.Spread:
            return "...";
        default:
            return Asserts.todo("unknown unary operator");
    }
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
    GetAsyncIter,
    NotifyConcurrentResult,
    // iter operation
    ForInNext,
    ForInIter,
    ForOfIter,
    ForOfClose,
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