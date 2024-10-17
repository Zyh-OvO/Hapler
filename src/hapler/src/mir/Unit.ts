export class UseBox {
    use_: Unit;
    user_: Unit;
    index_: number;
    private next_?: UseBox;
    private prev_?: UseBox;
    constructor(use: Unit, index: number, user: Unit) {
        this.use_ = use;
        this.index_ = index;
        this.user_ = user;
    }

    get use(): Unit {
        return this.use_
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
        return this.next_ == this.prev_;
    }

    set_use(use: Unit) {
        this.use_ = use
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
    private first_use_?: UseBox;
    private current?: UseBox;
    constructor(first_use?: UseBox) {
        this.first_use_ = first_use;
    }
    [Symbol.iterator]() {
        let ended = false;
        return {
            next() {
                if (ended) {
                    return { value: 1, done: true }
                }
                else {
                    return { value: undefined, done: false }
                }
            }
        }
    }
}

export abstract class Unit {
    private uses_: UseBox[];
    private first_user_?: UseBox;

    protected constructor(uses: Unit[]) {
        this.uses_ = uses.map((v, i) => new UseBox(v, i, this));
    }

    /**
     * uses
     */
    uses(): ReadonlyArray<UseBox> {
        return this.uses_
    }

    replaceUse(index: number, use: Unit): Unit {
        let old = this.uses_[index];
        this.unlink(old);
        this.uses_[index] = new UseBox(use, index, this);
        use.link(this.uses_[index]);
        return old.use;
    }

    private link(use: UseBox) {
        if (!this.first_user_) {
            this.first_user_ = use;
            use.link(use)
            return;
        }
        this.first_user_!.link(use);
    }

    private unlink(use: UseBox) {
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
        return new UserList(this.first_user_)
    }

    firstUser(): UseBox | undefined {
        return this.first_user_
    }

    replaceUsers(to: Unit) {
        if (!this.first_user_) {
            return
        }
        let first = this.first_user_!;
        if (to.first_user_) {
            to.first_user_.concat(first);
        }
        else {
            to.first_user_ = first;
        }
        
        let current = first;
        do {
            current.set_use(to);
            current = current.next!;
            if (current === first) {
                break;
            }
        } while (0);
    }
}