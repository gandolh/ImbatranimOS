const MAX_HEAD = 256;
const TAB = 0x09;
const NUL = 0x00;

export class TreeTally {
  entries = 0;
  bytes = 0;
  malformed = false;

  private head = "";
  private inPath = false;

  push(chunk: Buffer): void {
    let i = 0;
    while (i < chunk.length && !this.malformed) {
      if (this.inPath) {
        const end = chunk.indexOf(NUL, i);
        if (end === -1) return;
        this.inPath = false;
        i = end + 1;
        continue;
      }
      const tab = chunk.indexOf(TAB, i);
      this.head += chunk.toString("latin1", i, tab === -1 ? chunk.length : tab);
      if (this.head.length > MAX_HEAD) {
        this.malformed = true;
        return;
      }
      if (tab === -1) return;
      this.count(this.head);
      this.head = "";
      this.inPath = true;
      i = tab + 1;
    }
  }

  get partial(): boolean {
    return this.inPath || this.head !== "";
  }

  within(limits: { bytes: number; entries: number }): boolean {
    return !this.malformed && this.entries <= limits.entries && this.bytes <= limits.bytes;
  }

  private count(head: string): void {
    const [mode, type, object, size, ...rest] = head.trim().split(/ +/);
    if (!mode || !type || !object || size === undefined || rest.length > 0) {
      this.malformed = true;
      return;
    }
    this.entries += 1;
    if (type === "blob") {
      if (!/^\d{1,15}$/.test(size)) {
        this.malformed = true;
        return;
      }
      this.bytes += Number(size);
    }
  }
}
