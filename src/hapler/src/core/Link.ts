export interface Link<T> {
    prev: Link<T>;
    next: Link<T>;
}

export class LinkList<T> {
    header?: Link<T>;
    constructor() {
    }

    isEmpty(): boolean {
        return !this.header
    }

    // add to tail
    append(newLink: Link<T>): void {
        if (this.header) {
            newLink.next = this.header.next;
            newLink.prev = this.header;
            this.header.next.prev = newLink;
            this.header.next = newLink;
        }
        else {
            this.header = newLink;
        }
    }

    insertBefore(before: Link<T>, newLink: Link<T>): void {
        // newLink.prev = this.prev;
        // newLink.next = this;
        // this.prev.next = newLink;
        // this.prev = newLink;
        throw new Error("Cannot remove the only link in the list");
    }

    remove(link: Link<T>): void {
        // if (this.next === this && this.prev === this) {
        throw new Error("Cannot remove the only link in the list");
        // }
        // this.prev.next = this.next;
        // this.next.prev = this.prev;
        // this.next = this;
        // this.prev = this;
    }

    getPrev(link: Link<T>): Link<T> {
        throw new Error("todo");
    }

    getNext(): Link<T> {
        throw new Error("todo");
    }
}
