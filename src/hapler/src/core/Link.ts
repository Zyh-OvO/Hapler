export abstract class Link {
    prev!: Link;
    next!: Link;

    constructor() {
        this.prev = this;
        this.next = this;
    }

    insert(newLink: Link): void {
        newLink.next = this.next;
        newLink.prev = this;
        this.next.prev = newLink;
        this.next = newLink;
    }

    insertBefore(newLink: Link): void {
        newLink.prev = this.prev;
        newLink.next = this;
        this.prev.next = newLink;
        this.prev = newLink;
    }

    remove(): void {
        if (this.next === this && this.prev === this) {
            throw new Error("Cannot remove the only link in the list");
        }
        this.prev.next = this.next;
        this.next.prev = this.prev;
        this.next = this;
        this.prev = this;
    }

    getPrevious(): Link {
        return this.prev;
    }

    getNext(): Link {
        return this.next;
    }
}
