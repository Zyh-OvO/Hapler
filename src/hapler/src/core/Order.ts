export class Order {
    private value: number;
    private constructor(value: number) {
        this.value = value;
    }

    static GT = new Order(1);
    static EQ = new Order(0);
    static LT = new Order(-1);

    static cmp(left: number, right: number) {
        if (left === right) {
            return Order.EQ;
        }
        else if (left > right) {
            return Order.GT;
        }
        else {
            return Order.LT;
        }
    }

    toString():string{
        if(this === Order.GT){
            return "GT";
        }
        if(this === Order.EQ){
            return "EQ";
        }
        if(this === Order.LT){
            return "LT";
        }
        return "UnOrdered"
    }

    gt(): boolean {
        return this.value > 0
    }
    ge(): boolean {
        return this.value >= 0
    }
    eq(): boolean {
        return this.value === 0
    }
    lt(): boolean {
        return this.value < 0
    }
    le(): boolean {
        return this.value <= 0
    }
}