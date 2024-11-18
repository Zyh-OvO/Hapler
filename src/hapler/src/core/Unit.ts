import { DebugAsserts } from "../utils/DebugAsserts";
import { Order } from "./Order";

export interface Use<T extends Unit<T>> {
    get use(): T;
    get user(): T;
    get index(): number;
}

class UseBox<T extends Unit<T>> implements Use<T> {
    use_: T;
    user_: T;
    index_: number;
    private next_?: UseBox<T>;
    private prev_?: UseBox<T>;
    constructor(use: T, index: number, user: T) {
        this.use_ = use;
        this.user_ = user;
        this.index_ = index;
    }

    get use(): T {
        return this.use_
    }
    get user(): T {
        return this.user_
    }
    get index(): number {
        return this.index_
    }

    get next(): UseBox<T> | undefined {
        return this.next_;
    }

    // this must be first_use
    link(use: UseBox<T>) {
        DebugAsserts.assertNot(!!use.prev_ || !!use.next_, "use must not used");
        if (use === this) {
            use.prev_ = this;
            use.next_ = this;
            return;
        }
        DebugAsserts.assertNot(!this.prev_ || !this.next_, "this must in used");
        DebugAsserts.assertEq(this.use.firstUser(), this, "this must be first user");
        use.prev_ = this.prev_;
        this.prev_!.next_ = use;
        use.next_ = this;
        this.prev_ = use;
    }

    unlink() {
        if (this.next_ !== this) {
            this.next_!.prev_ = this.prev_;
            this.prev_!.next_ = this.next_;
        }
        this.next_ = undefined;
        this.prev_ = undefined;
    }

    isOnlyUser(): boolean {
        if (!this.next_) {
            return false;
        }
        return this.next_ === this.prev_;
    }

    setUse(use: T) {
        this.use_ = use
    }

    isolate() {
        this.next_ = this;
        this.prev_ = this;
    }

    concat(use: UseBox<T>) {
        let mtail = this.next_!;
        let tail = use.next_!;
        this.next_ = use.prev_;
        this.prev_ = tail;
        use.prev_ = mtail;
        use.next_ = this;
        mtail.next_ = use;
        tail.next_ = this;
    }
}

export class UserList<T extends Unit<T>> {
    private first_use?: UseBox<T>;
    private current?: UseBox<T>;
    constructor(first_use?: UseBox<T>) {
        this.first_use = first_use;
        this.current = first_use;
    }
    [Symbol.iterator]() {
        let list = this;
        return {
            next() {
                if (!list.current) {
                    return { value: undefined, done: true }
                }
                DebugAsserts.assertEq(list.current!.use_, list.first_use!.use_, "first use changes");
                let current = list.current!;
                list.current = current.next;
                if (!current.next || current.next === list.first_use) {
                    list.current = undefined;
                }
                return { value: current as Use<T>, done: false }
            }
        }
    }
}

export abstract class Unit<T extends Unit<T>> {
    private uses_: UseBox<Unit<T>>[];
    private first_user_?: UseBox<Unit<T>>;

    // if Unit has defs
    protected withDefs_: boolean = true;

    protected constructor(uses: T[]) {
        this.uses_ = uses.map((v, i) => new UseBox(v as Unit<T>, i, this));
        // console.log("use len " + uses.length);
        for (let i = 0; i < uses.length; i++) {
            uses[i].addUser(this.uses_[i]);
        }
    }

    get withDefs(): boolean {
        return this.withDefs_
    }

    useAt(index: number): Unit<T> {
        return this.uses_[index].use!
    }

    /**
     * uses
     */
    uses(): Iterable<Unit<T>> {
        return this.uses_.map((v) => v.use)
    }

    replaceUse(index: number, use: Unit<T>): Unit<T> {
        let old = this.uses_[index];
        this.removeUser(old);
        this.uses_[index] = new UseBox(use, index, this);
        use.addUser(this.uses_[index]);
        return old.use;
    }

    private addUser(use: UseBox<Unit<T>>) {
        if (!this.first_user_) {
            // console.log("first use " + use);
            use.link(use);
            if (this.withDefs_) {
                this.first_user_ = use;
            }
            // console.log(`use num ${this.cmpUserNum(3)} 3`);
            return;
        }
        else {
            // console.log("add use " + use);
            this.first_user_.link(use);
        }
        // console.log(`use num ${this.cmpUserNum(3)} 3`);
    }

    private removeUser(use: UseBox<Unit<T>>) {
        DebugAsserts.assertEq(use.use, this, "use must in this");
        if (use.use.firstUser() === use) {
            if (use.isOnlyUser()) {
                // only one user
                this.first_user_ = undefined;
            }
            else {
                this.first_user_ = use.next;
            }
        }
        use.unlink();
    }

    /**
     * defs
     */
    users(): UserList<Unit<T>> {
        DebugAsserts.assert(this.withDefs_, "with no defs");
        return new UserList(this.first_user_)
    }

    firstUser(): Use<Unit<T>> | undefined {
        DebugAsserts.assert(this.withDefs_, "with no defs");
        return this.first_user_
    }

    // return: Order
    cmpUserNum(num: number): Order {
        if (!this.withDefs) {
            return Order.GT;
        }
        let useNum = 0;
        let current = this.first_user_;
        do {
            if (!current) {
                // console.log("break num " + useNum);
                break;
            }
            useNum++;
            if (useNum > num) {
                return Order.GT;
            }
            current = current.next;
            if (current === this.first_user_) {
                // console.log("" + current + " meet header " + useNum);
                break;
            }
        } while (true);
        // console.log("user num " + useNum);
        return Order.cmp(useNum, num)
    }

    replaceUsers(to: Unit<T>) {
        if (!this.first_user_) {
            return
        }
        let first = this.first_user_!;
        if (to.first_user_) {
            to.first_user_.concat(first);
        }
        else if (to.withDefs) {
            to.first_user_ = first;
        }

        let current = first;
        do {
            current.setUse(to);
            let prev = current;
            current = current.next!;
            if (!to.withDefs) {
                prev.isolate();
            }
            if (current === first) {
                break;
            }
        } while (true);

    }
}