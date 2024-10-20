export class AbcTrap {
    catch_begin_label: string;
    catch_end_label: string;
    exception_record: string;
    try_begin_label: string;
    try_end_label: string;

    constructor(
        catchBeginLabel: string,
        catchEndLabel: string,
        exceptionRecord: string,
        tryBeginLabel: string,
        tryEndLabel: string
    ) {
        this.catch_begin_label = catchBeginLabel;
        this.catch_end_label = catchEndLabel;
        this.exception_record = exceptionRecord;
        this.try_begin_label = tryBeginLabel;
        this.try_end_label = tryEndLabel;
    }
}