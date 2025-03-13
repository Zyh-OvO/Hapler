import { DebugAsserts } from "../utils/DebugAsserts";

export interface Link<T> {
    prev?: Link<T>;
    next?: Link<T>;
}

export interface ReadOnlyList<T> extends Iterable<Link<T>> {
    header(): Link<T> | undefined;
}

export class LinkList<T> implements ReadOnlyList<T> {
    private header_?: Link<T>;
    constructor() {
    }

    [Symbol.iterator]() {
        let list = this;
        let nextLink = this.header_;
        return {
            next(): IteratorResult<Link<T>> {
                if (!nextLink) {
                    return { value: undefined, done: true }
                }
                // DebugAsserts.assertEq(list.current!.use_, list.first_use!.use_, "first use changes");
                let current = nextLink;
                nextLink = nextLink.next;
                if (nextLink === list.header_) {
                    nextLink = undefined;
                }
                return { value: current as Link<T>, done: false }
            }
        }
    }

    isEmpty(): boolean {
        return !this.header_
    }

    header(): Link<T> | undefined {
        return this.header_
    }

    append(newLink: Link<T>): void {
        if (!this.header_) {
            this.header_ = newLink;
            newLink.prev = newLink;
            newLink.next = newLink;
        } else {
            const tail = this.header_.prev!;
            tail.next = newLink;
            newLink.prev = tail;
            newLink.next = this.header_;
            this.header_.prev = newLink;
        }
    }

    insertBefore(before: Link<T>, newLink: Link<T>): void {
        DebugAsserts.assertNot(this.isEmpty(), "list must not empty");
        newLink.next = before;
        newLink.prev = before.prev;
        if (before.prev) {
            before.prev.next = newLink;
        }
        before.prev = newLink;

        if (before === this.header_) {
            this.header_ = newLink;
        }
    }

    insertAfter(after: Link<T>, newLink: Link<T>): void {
        newLink.prev = after;
        newLink.next = after.next;
        if (after.next) {
            after.next.prev = newLink;
        }
        after.next = newLink;

        if (after === this.header_!.prev) {
            this.header_!.prev = newLink;
        }
    }

    remove(link: Link<T>): void {
        if (link.next === link && link.prev === link) {
            this.header_ = undefined;
        } else {
            link.prev!.next = link.next;
            link.next!.prev = link.prev;
            if (link === this.header_) {
                this.header_ = link.next;
            }
        }

        link.prev = undefined;
        link.next = undefined;
    }

    replace(oldLink: Link<T>, newLink: Link<T>): void {
        if (oldLink.prev === oldLink && oldLink.next === oldLink) {
            this.header_ = newLink;
            newLink.prev = newLink;
            newLink.next = newLink;
        } else {
            newLink.prev = oldLink.prev;
            newLink.next = oldLink.next;

            if (oldLink.prev) {
                oldLink.prev.next = newLink;
            }
            if (oldLink.next) {
                oldLink.next.prev = newLink;
            }

            if (oldLink === this.header_) {
                this.header_ = newLink;
            }
        }

        oldLink.prev = undefined;
        oldLink.next = undefined;
    }

    contains(link: Link<T>): boolean {
        for (let l of this) {
            if (l === link) {
                return true;
            }
        }
        return false;
    }

    getPrev(link: Link<T>): Link<T> | undefined {
        return link.prev;
    }

    getNext(link: Link<T>): Link<T> | undefined {
        return link.next;
    }

    getTail(): Link<T> | undefined {
        return this.header_ ? this.header_!.prev! : undefined;
    }
}
