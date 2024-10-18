import { Order } from "./Order";

export interface Use {
    get use(): Unit;
    get user(): Unit;
    get index(): number;
}

class UseBox implements Use {
    use_: Unit;
    user_: Unit;
    index_: number;
    private next_?: UseBox;
    private prev_?: UseBox;
    constructor(use: Unit, index: number, user: Unit) {
        this.use_ = use;
        this.user_ = user;
        this.index_ = index;
    }

    get use(): Unit {
        return this.use_
    }
    get user(): Unit {
        return this.user_
    }
    get index(): number {
        return this.index_
    }

    get next(): UseBox | undefined {
        return this.next_;
    }

    // this must be first_use
    link(use: UseBox) {
        if (use.prev_ || use.next_) {
            throw "use must not used"
        }
        if (use === this) {
            use.prev_ = this;
            use.next_ = this;
            return;
        }
        if (!this.prev_ || !this.next_) {
            throw "this must in used"
        }
        if (this.use.firstUser() !== this) {
            throw "this must be first user"
        }
        use.prev_ = this.prev_;
        use.next_ = this;
        this.prev_ = use;
        // only one user
        if (this.next_ === this) {
            this.next_ = use;
        }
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

    setUse(use: Unit) {
        this.use_ = use
    }

    isolate() {
        this.next_ = this;
        this.prev_ = this;
    }

    concat(use: UseBox) {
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

export class UserList {
    private first_use?: UseBox;
    private current?: UseBox;
    constructor(first_use?: UseBox) {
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
                if (list.current!.use_ !== list.first_use!.use_) {
                    throw "first use changes"
                }
                let current = list.current!;
                list.current = current.next;
                if (!current.next || current.next === list.first_use) {
                    list.current = undefined;
                }
                return { value: current as Use, done: false }
            }
        }
    }
}

export abstract class Unit {
    private uses_: UseBox[];
    private first_user_?: UseBox;

    // if Unit has defs
    protected withDefs_: boolean = true;

    protected constructor(uses: Unit[]) {
        this.uses_ = uses.map((v, i) => new UseBox(v, i, this));
        console.log("use len " + uses.length);
        for (let i = 0; i < uses.length; i++) {
            uses[i].addUser(this.uses_[i]);
        }
    }

    get withDefs(): boolean {
        return this.withDefs_
    }

    useAt(index: number): Unit {
        return this.uses_[index].use!
    }

    /**
     * uses
     */
    uses(): ReadonlyArray<Use> {
        return this.uses_
    }

    replaceUse(index: number, use: Unit): Unit {
        let old = this.uses_[index];
        this.removeUser(old);
        this.uses_[index] = new UseBox(use, index, this);
        use.addUser(this.uses_[index]);
        return old.use;
    }

    private addUser(use: UseBox) {
        if (!this.first_user_) {
            console.log("addUser " + use);
            use.link(use)
            if (this.withDefs_) {
                this.first_user_ = use;
            }
            return;
        }
        this.first_user_!.link(use);
    }

    private removeUser(use: UseBox) {
        if (use.use !== this) {
            throw "use must in this"
        }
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
    users(): UserList {
        if (!this.withDefs_) {
            throw "with no defs"
        }
        return new UserList(this.first_user_)
    }

    firstUser(): Use | undefined {
        if (!this.withDefs_) {
            throw "with no defs"
        }
        return this.first_user_
    }

    // return:
    //      1:  >
    //      0:  =
    //      -1: <
    cmpUserNum(num: number): Order {
        if (!this.withDefs) {
            return Order.GT;
        }
        let useNum = 0;
        let current = this.first_user_;
        do {
            if (!current) {
                console.log("break num " + useNum);
                break;
            }
            useNum++;
            if (useNum > num) {
                return Order.GT;
            }
            current = current.next;
            if (current === this.first_user_) {
                break;
            }
        } while (1);
        console.log("user num " + useNum);
        return Order.cmp(useNum, num)
    }

    replaceUsers(to: Unit) {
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
        } while (0);

    }
}