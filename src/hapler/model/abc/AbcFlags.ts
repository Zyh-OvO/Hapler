export enum AbcFlags {
    NONE = 0x0,
    JUMP = 0x1,
    COND = 0x2,
    CALL = 0x4,
    RETURN = 0x8,
    ACC_READ = 0x10,
    ACC_WRITE = 0x20,
    PSEUDO = 0x40,
    THROWING = 0x80,
    METHOD_ID = 0x100,
    FIELD_ID = 0x200,
    TYPE_ID = 0x400,
    STRING_ID = 0x800,
    LITERALARRAY_ID = 0x1000,
    CALL_RANGE = 0x2000
};