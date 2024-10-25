export interface Link<T> {
    prev?: Link<T>;
    next?: Link<T>;
}

export class LinkList<T> {
    header?: Link<T>;
    constructor() {
    }

    isEmpty(): boolean {
        return !this.header
    }

    append(newLink: Link<T>): void {
        if (this.isEmpty()) {
            this.header = newLink;
            newLink.prev = newLink;
            newLink.next = newLink;
        } else {
            const tail = this.header!.prev!;
            tail.next = newLink;
            newLink.prev = tail;
            newLink.next = this.header;
            this.header!.prev = newLink;
        }
    }

    insertBefore(before: Link<T>, newLink: Link<T>): void {
        if (this.isEmpty())
            throw new Error("List is empty");
        newLink.next = before;
        newLink.prev = before.prev;
        if (before.prev) {
            before.prev.next = newLink;
        }
        before.prev = newLink;

        if (before === this.header) {
            this.header = newLink;
        }
    }

    insertAfter(after: Link<T>, newLink: Link<T>): void {
        newLink.prev = after;
        newLink.next = after.next;
        if (after.next) {
            after.next.prev = newLink;
        }
        after.next = newLink;

        if (after === this.header!.prev) {
            this.header!.prev = newLink;
        }
    }

    remove(link: Link<T>): void {
        if (link.next === link && link.prev === link) {
            this.header = undefined;
        } else {
            link.prev!.next = link.next;
            link.next!.prev = link.prev;
            if (link === this.header) {
                this.header = link.next;
            }
        }

        link.prev = undefined;
        link.next = undefined;
    }

    getPrev(link: Link<T>): Link<T> | undefined {
        return link.prev;
    }

    getNext(link: Link<T>): Link<T> | undefined {
        return link.next;
    }
}
