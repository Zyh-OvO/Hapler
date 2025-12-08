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
    FunctionObject,
    NewTarget,
    This,
    Super,
    Arguments,
    RestArgs,
}

export function contextSymbol2String(op: MirContextSymbol): string {
    switch (op) {
        case MirContextSymbol.FunctionObject:
            return "FunctionObject";
        case MirContextSymbol.NewTarget:
            return "NewTarget";
        case MirContextSymbol.This:
            return "this";
        case MirContextSymbol.Super:
            return "super";
        case MirContextSymbol.Arguments:
            return "arguments";
        case MirContextSymbol.RestArgs:
            return "restArgs";
        default:
            return Asserts.todo(`${op} unknown context symbol`);
    }
}