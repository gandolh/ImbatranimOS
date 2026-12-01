import { readFileSync, writeFileSync } from "node:fs";

export const LINUX_APP_OOM_SCORE_ADJ = 1000;

/**
 * When a launched app's score is raised again: an app may set its own back
 * while it starts (Firefox's main process does, to 0), and an unprivileged
 * process may lower its score to where it began. Raised again once it is up,
 * it stays.
 */
export const REAPPLY_OOM_SCORE_AFTER_MS = [5_000, 30_000] as const;

export function raiseOomScore(pid: number, write: (path: string, data: string) => void = writeFileSync): void {
  try {
    write(`/proc/${pid}/oom_score_adj`, String(LINUX_APP_OOM_SCORE_ADJ));
  } catch {
    // Gone already, or no /proc (outside Linux): nothing to raise.
  }
}

export function parseOomKills(text: string): number | null {
  const m = /^oom_kill (\d+)$/m.exec(text);
  return m ? Number(m[1]) : null;
}

export class OomKills {
  private seen: number | null;

  constructor(private readonly read: () => string = () => readFileSync("/sys/fs/cgroup/memory.events", "utf8")) {
    this.seen = this.count();
  }

  private count(): number | null {
    try {
      return parseOomKills(this.read());
    } catch {
      return null;
    }
  }

  happened(): boolean {
    const now = this.count();
    if (now === null) return false;
    const more = this.seen !== null && now > this.seen;
    this.seen = now;
    return more;
  }
}
