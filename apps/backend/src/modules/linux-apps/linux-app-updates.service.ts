import { required } from "../../lib/required";
import { ConflictException, Injectable, Logger, OnModuleInit } from "@nestjs/common";
import { execFile } from "child_process";
import { existsSync } from "fs";
import { join } from "path";
import { promisify } from "util";
import { childEnv } from "../../child-env";
import { downloadRaw, downloadSnapshotIndex, newestSnapshot, type Download, type Fetch } from "./channel";
import { currentGeneration, deleteGenerationsExcept, hasGeneration } from "./generations";
import { pinIndexDir, pinStateFile, xwaylandBinary, type LinuxAppsPaths } from "./linux-apps.paths";
import { LinuxAppsService, type InstalledApp, type Job, type JobSteps, type PinsNow } from "./linux-apps.service";
import {
  compareSnapshots,
  diffVersions,
  nextRelease,
  rowsByAttr,
  writePinState,
  type KeptPin,
  type Pin,
  type PinState,
  type VersionDiff,
} from "./pins";

const run = promisify(execFile);

const RELEASES_AHEAD = 4;

export interface PinView {
  release: string;
  snapshot: string;
  commit: string;
}

/** A pin to rebuild the installed apps on, and what that does to them. */
export interface Offer extends PinView, VersionDiff {}

export interface UpdatesStatus {
  /** Linux apps are here and the image's pin names its snapshot. */
  available: boolean;
  current: (PinView & { fromImage: boolean }) | null;
  /** The pin Go back returns to, while its apps are still on disk. */
  previous: PinView | null;
  checkedAt: number | null;
  /** The current pin, for installed apps built from another commit (a newer image's pin left them behind). */
  rebuild: Offer | null;
  /** A newer snapshot of the current release: fixes. */
  update: Offer | null;
  /** A newer release, which the owner takes when they choose. */
  upgrade: Offer | null;
}

function view(pin: Pin): PinView {
  return { release: pin.release, snapshot: pin.snapshot, commit: pin.commit };
}

function flakeRef(commit: string): string {
  return `github:NixOS/nixpkgs/${commit}`;
}

/**
 * What the last check found that is newer than `current`. A newer release
 * the desktop has reached since (a newer image moved the pin onto it) is
 * offered as the Update, the newer of it and any stored one, never as an
 * Upgrade to the release it is on.
 */
function offered(state: PinState, current: Pin): { update: Pin | null; upgrade: Pin | null } {
  const newer = (pin: Pin | null) => (pin && compareSnapshots(pin.snapshot, current.snapshot) > 0 ? pin : null);
  let update = newer(state.update);
  let upgrade = newer(state.upgrade);
  if (upgrade?.release === current.release) {
    if (!update || compareSnapshots(upgrade.snapshot, update.snapshot) > 0) update = upgrade;
    upgrade = null;
  }
  return { update, upgrade };
}

/**
 * Settings → Updates for Linux apps: Check asks the release's channel (and
 * the next release's) for a newer snapshot; Update or Upgrade moves the pin
 * and rebuilds every installed app on it; Rebuild rebuilds the apps a newer
 * image's pin left on an older commit, moving nothing; Go back returns to
 * the pin before.
 *
 * The pin moves in the user flake registry ($NIX_CONFIG_HOME/registry.json,
 * on the /nix volume), which Nix reads before the image's system registry,
 * so `nixpkgs#…` follows it everywhere, the Terminal included. A move keeps
 * the profile generation that holds the old pin's apps, and deletes every
 * older one, so the machine keeps two pins and never three. Everything here
 * runs as a job, one at a time with installs and removals, and only from a
 * button: boot never downloads.
 */
@Injectable()
export class LinuxAppUpdatesService implements OnModuleInit {
  private readonly logger = new Logger(LinuxAppUpdatesService.name);
  /** A test swaps these. */
  fetch: Fetch = (input, init) => fetch(input, init);
  download: Download = downloadRaw;
  /** The last diffs worked out, by what they depend on. */
  private readonly diffs = new Map<string, VersionDiff>();

  constructor(private readonly apps: LinuxAppsService) {}

  async onModuleInit(): Promise<void> {
    await this.reconcile().catch((err: Error) => this.logger.warn(`Reading the moved pin failed: ${err.message}`));
  }

  private get paths(): LinuxAppsPaths | null {
    return this.apps.paths;
  }

  /**
   * An image whose pin is at least as new as the moved one wins: the move
   * and its Go back are forgotten, and `nixpkgs` means the image's pin
   * again. Its apps stay as they are until the next Update, as they always
   * did after a new image.
   */
  async reconcile(): Promise<void> {
    const p = this.paths;
    const pins = await this.apps.pins();
    if (!p || !pins) return;
    const moved = pins.state.current;
    if (moved && pins.fromImage && pins.image) {
      this.logger.log(
        `The image's pin ${pins.image.snapshot} is not older than the moved ${moved.snapshot}; Linux apps install from the image's pin again`,
      );
      await writePinState(pinStateFile(p), {
        ...pins.state,
        current: null,
        previous: null,
      });
      await run("nix", ["registry", "remove", "nixpkgs"], {
        env: childEnv(),
        timeout: 60_000,
      }).catch((err: Error) => this.logger.warn(`nix registry remove failed: ${err.message}`));
    }
    await this.apps.pruneIndexes();
  }

  /** Whether Go back can return to `prev`: its apps are on disk, and the image's pin isn't newer. */
  private async restorable(pins: PinsNow, prev: KeptPin): Promise<boolean> {
    const p = required(this.paths, "the Linux apps paths");
    const image = pins.image;
    if (image && prev.commit !== image.commit && compareSnapshots(prev.snapshot, image.snapshot) < 0) return false;
    return prev.generation === null || hasGeneration(p.profile, prev.generation);
  }

  async status(): Promise<UpdatesStatus> {
    const pins = await this.apps.pins();
    const current = pins?.effective;
    if (!pins || !current)
      return {
        available: false,
        current: null,
        previous: null,
        checkedAt: null,
        rebuild: null,
        update: null,
        upgrade: null,
      };
    const installed = await this.installedFromNixpkgs();
    const prev = pins.state.previous;
    const { update, upgrade } = offered(pins.state, current);
    return {
      available: true,
      current: { ...view(current), fromImage: pins.fromImage },
      previous: prev && (await this.restorable(pins, prev)) ? view(prev) : null,
      checkedAt: pins.state.checkedAt,
      rebuild: await this.rebuildOffer(current, installed),
      update: update && (await this.offer(current, update, installed)),
      upgrade: upgrade && (await this.offer(current, upgrade, installed)),
    };
  }

  private async installedFromNixpkgs(): Promise<InstalledApp[]> {
    return (await this.apps.installed()).filter((a) => a.nixpkgs);
  }

  /**
   * The installed apps' versions now (their store paths) against `to`'s, as
   * the Rebuild counts them, so an app built on an older pin shows the whole
   * change it will get. Null when `to`'s list is gone.
   */
  private async offer(from: Pin, to: Pin, installed: InstalledApp[]): Promise<Offer | null> {
    const key = [from.commit, to.commit, ...installed.map((a) => `${a.name}=${a.attr}@${a.version}`)].join("|");
    const attrs = new Set(installed.map((a) => a.attr));
    const diff = await this.diff(key, `Comparing ${from.snapshot} with ${to.snapshot}`, async () =>
      diffVersions(installed, new Map(), rowsByAttr(await this.apps.rowsFor(to.commit), attrs)),
    );
    return diff && { ...view(to), ...diff };
  }

  /**
   * Rebuild, when installed apps were built from another commit than the
   * current pin's: each one's version now (its store path) against the
   * version in the current pin's list. An app the list doesn't have can't
   * be rebuilt, so on its own it offers nothing. Null when every app is on
   * the current pin.
   */
  private async rebuildOffer(current: Pin, installed: InstalledApp[]): Promise<Offer | null> {
    const behind = installed.filter((a) => a.commit !== null && a.commit !== current.commit);
    if (!behind.length) return null;
    const key = ["rebuild", current.commit, ...behind.map((a) => `${a.name}=${a.attr}@${a.version}@${a.commit}`)];
    const attrs = new Set(behind.map((a) => a.attr));
    const diff = await this.diff(key.join("|"), `Comparing the installed apps with ${current.snapshot}`, async () =>
      diffVersions(behind, new Map(), rowsByAttr(await this.apps.rowsFor(current.commit), attrs)),
    );
    return diff && diff.missing.length < behind.length ? { ...view(current), ...diff } : null;
  }

  /** A diff worked out once per `key`; null, with a warning, when a list can't be read. */
  private async diff(key: string, what: string, work: () => Promise<VersionDiff>): Promise<VersionDiff | null> {
    const known = this.diffs.get(key);
    if (known) return known;
    let diff: VersionDiff;
    try {
      diff = await work();
    } catch (err) {
      this.logger.warn(`${what} failed: ${(err as Error).message}`);
      return null;
    }
    if (this.diffs.size >= 4) this.diffs.clear();
    this.diffs.set(key, diff);
    return diff;
  }

  /** Check for updates: the newest snapshot of this release, and any newer release. */
  check(): Job {
    this.apps.requireNoJob();
    const p = this.paths;
    if (!p) throw new ConflictException("Linux apps are not available here");
    return this.apps.runJob("check", "", async (steps) => {
      const pins = await this.apps.pins();
      const current = pins?.effective;
      if (!current) throw new Error("This image's pin file names no snapshot, so there is nothing to compare with");
      steps.phase(`Asking channels.nixos.org about ${current.release}`);
      const head = await newestSnapshot(current.release, this.fetch);
      const update = head && compareSnapshots(head.snapshot, current.snapshot) > 0 ? head : null;
      steps.log(
        !head
          ? `There is no channel for ${current.release}.\n`
          : update
            ? `${head.snapshot} is newer than ${current.snapshot}.\n`
            : `${current.snapshot} is the newest.\n`,
      );
      let upgrade: Pin | null = null;
      let release = nextRelease(current.release);
      for (let i = 0; release && i < RELEASES_AHEAD; i++) {
        steps.phase(`Looking for ${release}`);
        const found = await newestSnapshot(release, this.fetch);
        if (!found) {
          steps.log(`${release} isn't out yet.\n`);
          break;
        }
        steps.log(`${found.snapshot} is out.\n`);
        upgrade = found;
        release = nextRelease(release);
      }
      for (const pin of [update, upgrade]) if (pin) await this.fetchList(steps, pin);
      const state = required(await this.apps.pins(), "the pins").state;
      await writePinState(pinStateFile(p), {
        ...state,
        checkedAt: Date.now(),
        update,
        upgrade,
      });
      await this.apps.pruneIndexes();
    });
  }

  /** A pin's package list, unless the machine has it already. */
  private async fetchList(steps: JobSteps, pin: Pin): Promise<void> {
    const dir = pinIndexDir(required(this.paths, "the Linux apps paths"), pin.commit);
    if (!existsSync(join(dir, "packages.json.br"))) {
      steps.phase(`Getting ${pin.snapshot}'s package list`);
      await downloadSnapshotIndex(pin, dir, this.download);
    }
    await this.apps.rowsFor(pin.commit);
  }

  /** The pin being left, with the generations that hold its apps. */
  private async keep(pin: Pin): Promise<KeptPin> {
    const p = required(this.paths, "the Linux apps paths");
    return {
      ...view(pin),
      generation: (await currentGeneration(p.profile))?.current ?? null,
      xwaylandGeneration: (await currentGeneration(p.xwaylandProfile))?.current ?? null,
    };
  }

  /** `nixpkgs` → `pin`: the image's own pin needs no entry of its own. */
  private pointAt(steps: JobSteps, pin: Pin, image: Pin | null): Promise<void> {
    return pin.commit === image?.commit
      ? steps.run("nix", ["registry", "remove", "nixpkgs"])
      : steps.run("nix", ["registry", "add", "nixpkgs", flakeRef(pin.commit)]);
  }

  /** After a failed move: the registry and the profiles as they were. */
  private async undo(steps: JobSteps, leaving: KeptPin, image: Pin | null): Promise<void> {
    steps.phase("Putting things back as they were");
    try {
      await this.pointAt(steps, leaving, image);
      await this.rollBack(steps, leaving);
    } catch (err) {
      steps.log(`Not everything went back: ${(err as Error).message}\n`);
    }
  }

  /** The profiles back on the generations `kept` holds. */
  private async rollBack(steps: JobSteps, kept: KeptPin): Promise<void> {
    const p = required(this.paths, "the Linux apps paths");
    for (const [profile, gen] of [
      [p.profile, kept.generation],
      [p.xwaylandProfile, kept.xwaylandGeneration],
    ] as const) {
      const now = await currentGeneration(profile);
      if (gen !== null && now && now.current !== gen)
        await steps.run("nix", ["profile", "rollback", "--profile", profile, "--to", String(gen)]);
    }
  }

  /** The installed apps a rebuild on `pin` takes: those its list has. The others are logged and stay. */
  private async rebuildPlan(steps: JobSteps, pin: Pin): Promise<{ names: string[]; impure: boolean }> {
    const installed = await this.installedFromNixpkgs();
    const rows = rowsByAttr(await this.apps.rowsFor(pin.commit), new Set(installed.map((a) => a.attr)));
    const moving = installed.filter((a) => rows.has(a.attr));
    for (const a of installed)
      if (!rows.has(a.attr)) steps.log(`${a.name} isn't in ${pin.snapshot}'s list, so it stays as it is.\n`);
    return {
      names: moving.map((a) => a.name),
      impure: moving.some((a) => required(rows.get(a.attr), a.attr)[4] === 1),
    };
  }

  /** The rebuild Update, Upgrade and Rebuild share: `nix profile upgrade` of the planned apps, then of Xwayland. */
  private async rebuildApps(steps: JobSteps, pin: Pin, plan: { names: string[]; impure: boolean }): Promise<void> {
    const p = required(this.paths, "the Linux apps paths");
    if (plan.names.length) {
      steps.phase(
        `Rebuilding ${plan.names.length === 1 ? "your app" : `your ${plan.names.length} apps`} on ${pin.snapshot}`,
      );
      await steps.run("nix", ["profile", "upgrade", ...(plan.impure ? ["--impure"] : []), ...plan.names]);
    }
    if (existsSync(xwaylandBinary(p))) {
      steps.phase("Rebuilding Xwayland");
      await steps.run("nix", ["profile", "upgrade", "--profile", p.xwaylandProfile, "--all"]);
    }
  }

  /**
   * Every profile generation but the current one and `keep`'s, then a
   * garbage collection. A failure here leaves the job done: Free space
   * finishes it.
   */
  private async deleteOlder(steps: JobSteps, phase: string, keep: KeptPin | null): Promise<void> {
    const p = required(this.paths, "the Linux apps paths");
    steps.phase(phase);
    const kept = (n: number | null | undefined) => (typeof n === "number" ? [n] : []);
    try {
      const gone = [
        ...(await deleteGenerationsExcept(p.profile, kept(keep?.generation))),
        ...(await deleteGenerationsExcept(p.xwaylandProfile, kept(keep?.xwaylandGeneration))),
      ];
      if (gone.length) steps.log(`Deleted ${gone.length} older generation${gone.length === 1 ? "" : "s"}.\n`);
      await steps.run("nix", ["store", "gc"]);
    } catch (err) {
      steps.log(`The clean-up stopped (${(err as Error).message}); Free space finishes it.\n`);
    }
  }

  /**
   * Update (a newer snapshot of this release) or Upgrade (a newer release):
   * the pin moves and every installed app is rebuilt on it, Xwayland too.
   * The old pin's apps stay on disk for Go back; anything older goes.
   */
  async move(kind: "update" | "upgrade", commit: string, session: unknown): Promise<Job> {
    this.apps.requireSession(session);
    this.apps.requireNoJob();
    const p = this.paths;
    const pins = await this.apps.pins();
    const from = pins?.effective;
    const target = pins && from ? offered(pins.state, from)[kind] : null;
    if (!p || !pins || !from || !target || target.commit !== commit)
      throw new ConflictException("That update is no longer on offer. Check for updates again.");
    return this.apps.runJob(kind, target.snapshot, async (steps) => {
      await this.fetchList(steps, target);
      const plan = await this.rebuildPlan(steps, target);
      const leaving = await this.keep(from);
      steps.phase(`Moving the pin to ${target.snapshot}`);
      await steps.run("nix", ["registry", "add", "nixpkgs", flakeRef(target.commit)]);
      try {
        await this.rebuildApps(steps, target, plan);
      } catch (err) {
        await this.undo(steps, leaving, pins.image);
        throw err;
      }
      const state = required(await this.apps.pins(), "the pins").state;
      await writePinState(pinStateFile(p), {
        ...state,
        current: view(target),
        previous: leaving,
        update: null,
        upgrade: kind === "upgrade" ? null : state.upgrade,
      });
      this.apps.invalidateIndex();
      await this.deleteOlder(steps, "Deleting older releases", leaving);
      await this.apps.pruneIndexes();
    });
  }

  /**
   * Rebuild: the installed apps a newer image's pin left on another commit
   * are rebuilt on the pin the desktop already has, with the step Update
   * runs. Nothing moves: the registry and `pins.json` stay, and so does the
   * generation Go back returns to while Go back can use it; when the image's
   * pin is newer than the previous one, that generation goes with the builds
   * it replaced.
   */
  async rebuild(commit: string, session: unknown): Promise<Job> {
    this.apps.requireSession(session);
    this.apps.requireNoJob();
    const pins = await this.apps.pins();
    const current = pins?.effective;
    if (
      !this.paths ||
      !current ||
      current.commit !== commit ||
      !(await this.rebuildOffer(current, await this.installedFromNixpkgs()))
    )
      throw new ConflictException("That update is no longer on offer. Check for updates again.");
    return this.apps.runJob("rebuild", current.snapshot, async (steps) => {
      const plan = await this.rebuildPlan(steps, current);
      const before = await this.keep(current);
      try {
        await this.rebuildApps(steps, current, plan);
      } catch (err) {
        steps.phase("Putting things back as they were");
        await this.rollBack(steps, before).catch((e: Error) => steps.log(`Not everything went back: ${e.message}\n`));
        throw err;
      }
      const after = required(await this.apps.pins(), "the pins");
      const previous = after.state.previous;
      const keep = previous && (await this.restorable(after, previous)) ? previous : null;
      await this.deleteOlder(steps, "Deleting the old builds", keep);
    });
  }

  /** Go back: the previous pin and the apps it had, the current pin kept in its place. */
  async goBack(session: unknown): Promise<Job> {
    this.apps.requireSession(session);
    this.apps.requireNoJob();
    const p = this.paths;
    const pins = await this.apps.pins();
    const from = pins?.effective;
    const prev = pins?.state.previous;
    if (!p || !pins || !from || !prev || !(await this.restorable(pins, prev)))
      throw new ConflictException("There is no earlier release to go back to.");
    return this.apps.runJob("go-back", prev.snapshot, async (steps) => {
      const leaving = await this.keep(from);
      steps.phase(`Moving the pin back to ${prev.snapshot}`);
      await this.pointAt(steps, prev, pins.image);
      try {
        if (prev.generation !== null && prev.generation !== leaving.generation) {
          steps.phase("Bringing back its apps");
          await steps.run("nix", ["profile", "rollback", "--to", String(prev.generation)]);
        }
        const xw = prev.xwaylandGeneration;
        if (xw !== null && xw !== leaving.xwaylandGeneration && (await hasGeneration(p.xwaylandProfile, xw)))
          await steps.run("nix", ["profile", "rollback", "--profile", p.xwaylandProfile, "--to", String(xw)]);
        else await this.apps.xwaylandSteps(steps);
      } catch (err) {
        await this.undo(steps, leaving, pins.image);
        throw err;
      }
      const state = required(await this.apps.pins(), "the pins").state;
      await writePinState(pinStateFile(p), {
        ...state,
        current: prev.commit === pins.image?.commit ? null : view(prev),
        previous: leaving,
      });
      this.apps.invalidateIndex();
      await this.apps.pruneIndexes();
    });
  }
}
