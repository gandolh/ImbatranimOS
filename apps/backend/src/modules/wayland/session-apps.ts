import { Injectable } from "@nestjs/common";
import { readdirSync, readFileSync } from "fs";

/** What `/proc/<pid>/stat` says about a process's groups. */
export interface ProcGroups {
  pgrp: number;
  session: number;
  /** Its controlling terminal; 0 for none. */
  tty: number;
}

/** Parse `/proc/<pid>/stat`. The command name may hold spaces and parentheses. */
export function parseStat(stat: string): ProcGroups | null {
  const end = stat.lastIndexOf(")");
  if (end < 0) return null;
  const fields = stat.slice(end + 2).split(" ");
  const pgrp = Number(fields[2]);
  const session = Number(fields[3]);
  const tty = Number(fields[4]);
  if (![pgrp, session, tty].every(Number.isInteger)) return null;
  return { pgrp, session, tty };
}

export function procGroups(pid: number): ProcGroups | null {
  try {
    return parseStat(readFileSync(`/proc/${pid}/stat`, "utf8"));
  } catch {
    return null;
  }
}

/**
 * The process groups a session's apps run in, which the session's end stops
 * and the cover screen freezes. Apps started from Start are each in a group
 * of their own (recorded when launched). Apps started from a Terminal are
 * found through the session socket's clients (the host reads each one's pid
 * with `SO_PEERCRED`): their group, unless that is a Terminal shell's own
 * (a session leader with a terminal, which an app started without job
 * control shares) or the backend's.
 */
export function clientGroups(pids: readonly number[], own: number | null = ownGroup()): number[] {
  const out = new Set<number>();
  for (const pid of pids) {
    const g = procGroups(pid);
    if (!g || g.pgrp <= 1 || g.pgrp === own) continue;
    if (g.pgrp === g.session && g.tty !== 0) continue;
    out.add(g.pgrp);
  }
  return [...out];
}

/** The groups of a terminal's jobs: every process in the session its shell, `leader`, started, the shell gone or not. */
export function terminalGroups(leader: number): number[] {
  const out = new Set<number>();
  for (const name of readdirSync("/proc")) {
    const g = /^\d+$/.test(name) ? procGroups(Number(name)) : null;
    if (g?.session === leader) out.add(g.pgrp);
  }
  return [...out];
}

let cachedOwnGroup: number | null | undefined;
export function ownGroup(): number | null {
  if (cachedOwnGroup === undefined) cachedOwnGroup = procGroups(process.pid)?.pgrp ?? null;
  return cachedOwnGroup;
}

/** Signal each group; a group already gone is skipped. Returns the groups signalled. */
export function signalGroups(groups: readonly number[], signal: NodeJS.Signals): number[] {
  const done: number[] = [];
  for (const g of groups) {
    if (g <= 1) continue;
    try {
      process.kill(-g, signal);
      done.push(g);
    } catch {
      // Gone, or not ours.
    }
  }
  return done;
}

/** Stop one process of a group that goes on running; one already gone is skipped. */
export function stopProcess(pid: number): void {
  try {
    process.kill(pid, "SIGSTOP");
  } catch {
    // Gone, or not ours.
  }
}

/** Groups with a process still in them. */
export function liveGroups(groups: readonly number[]): number[] {
  return groups.filter((g) => {
    try {
      process.kill(-g, 0);
      return true;
    } catch {
      return false;
    }
  });
}

/** Apps started from Start, and the session's bus, by desktop session. */
@Injectable()
export class SessionApps {
  private readonly launched = new Map<string, Set<number>>();
  private readonly buses = new Map<string, number>();

  /** The `bus` ends with the session as an app does, but stays awake for a Terminal's jobs. */
  record(session: string, group: number, as: "app" | "bus" = "app"): void {
    const set = this.launched.get(session) ?? new Set<number>();
    set.add(group);
    this.launched.set(session, set);
    if (as === "bus") this.buses.set(session, group);
  }

  /** The group's leader exited; its group may still hold children. */
  exited(session: string, group: number): void {
    if (liveGroups([group]).length > 0) return;
    this.launched.get(session)?.delete(group);
    if (this.buses.get(session) === group) this.buses.delete(session);
  }

  groups(session: string): number[] {
    return [...(this.launched.get(session) ?? [])];
  }

  bus(session: string): number | null {
    return this.buses.get(session) ?? null;
  }

  forget(session: string): void {
    this.launched.delete(session);
    this.buses.delete(session);
  }
}
