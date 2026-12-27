/** One SourceBuffer. Additions and removals run one after another, since it takes one at a time. */
export class Lane {
  private tail: Promise<void> = Promise.resolve();
  private pieces: { start: number; bytes: number }[] = [];
  private readonly buffer: SourceBuffer;

  constructor(buffer: SourceBuffer) {
    this.buffer = buffer;
  }

  /** `start` is the film's second a piece begins at, null for the head that holds no film. */
  append(data: Uint8Array<ArrayBuffer>, start: number | null, isWanted: () => boolean): Promise<void> {
    if (start !== null) this.pieces.push({ start, bytes: data.byteLength });
    return this.enqueue(() => this.buffer.appendBuffer(data), isWanted);
  }

  remove(from: number, to: number): Promise<void> {
    this.pieces = this.pieces.filter(({ start }) => start >= to);
    return this.enqueue(() => this.buffer.remove(from, to));
  }

  /** Resolves when nothing is on its way into or out of the buffer. */
  async settled(): Promise<void> {
    for (let tail = null; tail !== this.tail; await tail) tail = this.tail;
  }

  get starts(): number[] {
    return this.pieces.map(({ start }) => start);
  }

  bytesAhead(now: number): number {
    return this.pieces.reduce((sum, { start, bytes }) => (start > now ? sum + bytes : sum), 0);
  }

  bytesBehind(now: number): number {
    return this.pieces.reduce((sum, { start, bytes }) => (start > now ? sum : sum + bytes), 0);
  }

  private enqueue(act: () => void, isWanted = () => true): Promise<void> {
    const done = this.tail.then(() => {
      if (!isWanted()) return;
      return new Promise<void>((resolve, reject) => {
        this.buffer.addEventListener("updateend", () => resolve(), { once: true });
        try {
          act();
        } catch (err) {
          reject(err as Error);
        }
      });
    });
    this.tail = done.catch(() => undefined);
    return done;
  }
}
