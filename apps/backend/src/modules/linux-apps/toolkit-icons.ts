import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { dirname, isAbsolute, join } from "node:path";

/**
 * The desktop's icon theme, named where the toolkits of Linux apps read it, so
 * a GTK app draws its own buttons and file dialogs from the set the desktop
 * shows, in the desktop's mode.
 *
 * Each toolkit reads the name from a file of its own in the user's config
 * folder. GTK 3 on Wayland reads GSettings and ignores `settings.ini` while
 * the schemas are there, so apps get `GSETTINGS_BACKEND=keyfile`
 * (`toolkitEnv`) and the name goes into GLib's keyfile. GTK 4 reads
 * `gtk-4.0/settings.ini`, and a GTK 3 build without schemas reads
 * `gtk-3.0/settings.ini`. Qt gets no name: a KDE session would give it one, and
 * would change its colours too (decisions-linux-apps-input-files-look.md).
 *
 * A GTK 3 window stays light when the desktop goes dark, and a downloaded
 * set's dark variant draws its small icons light, so GTK 3's two files always
 * name the light variant. GTK 4's file follows the mode, as libadwaita's
 * windows do.
 *
 * The three files are the user's. One key is written in each, and every other
 * line stays as it was.
 */

type Mode = "light" | "dark";

/** Our own themes, by the folders the image holds (`scripts/icon-themes.mjs`). A spec pins the table. */
const OWN: Record<"apricot" | "classic", Record<Mode, string>> = {
  apricot: { light: "ImbatranimOS-Apricot-Light", dark: "ImbatranimOS-Apricot-Dark" },
  classic: { light: "ImbatranimOS-Classic", dark: "ImbatranimOS-Classic-Dark" },
};

/** The downloaded sets' folders, mirrored from the desktop's appearance store. Each has a `-light` and a `-dark` variant. */
const SETS: Record<string, string> = { fluent: "Fluent", whitesur: "WhiteSur" };

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

/**
 * The Linux icon theme for a stored appearance dotfile (the persisted JSON as
 * the desktop writes it): our own theme for the look and the mode, or a
 * downloaded set's variant for the mode. Nothing saved, something unreadable
 * or an unknown choice reads as Apricot's light theme. A blob from before
 * looks has the mode in `theme`. `ground` stands in for the desktop's mode
 * where the windows that draw the icons keep one ground of their own.
 */
export function iconThemeName(raw: string | null | undefined, ground?: Mode): string {
  let state: Record<string, unknown> = {};
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (isRecord(parsed) && isRecord(parsed.state)) state = parsed.state;
  } catch {
    // unreadable: the defaults
  }
  const legacy = state.theme === "light" || state.theme === "dark";
  const mode: Mode = ground ?? ((legacy ? state.theme : state.mode) === "dark" ? "dark" : "light");
  if (typeof state.icons === "string" && Object.hasOwn(SETS, state.icons)) return `${SETS[state.icons]}-${mode}`;
  return OWN[state.theme === "classic" ? "classic" : "apricot"][mode];
}

/**
 * `text`, a key file (GLib's format, which `settings.ini` has too), with `key`
 * set to `value` in `[group]`. The key's line is replaced where it stands:
 * the last one when it is there twice, which is the one a reader obeys. A
 * group without the key gets it after its last entry, and a file without the
 * group gets the group at its end. Every other line comes back as it was, and
 * so does the whole text when the key holds the value already.
 */
export function withKey(text: string, group: string, key: string, value: string): string {
  const entry = `${key}=${value}`;
  const lines = text.split("\n");
  const setsKey = (line: string) => {
    const t = line.trimStart();
    return t.startsWith(key) && /^\s*=/.test(t.slice(key.length));
  };
  let inGroup = false;
  let sections = 0;
  let found = -1;
  let lastEntry = -1;
  lines.forEach((line, i) => {
    const header = /^\s*\[([^\]]*)\]\s*$/.exec(line);
    if (header) {
      inGroup = header[1] === group;
      if (inGroup && ++sections === 1) lastEntry = i;
      return;
    }
    if (!inGroup) return;
    if (setsKey(line)) found = i;
    const t = line.trim();
    if (sections === 1 && t !== "" && !t.startsWith("#")) lastEntry = i;
  });
  if (found >= 0) {
    if (lines[found] === entry) return text;
    lines[found] = entry;
    return lines.join("\n");
  }
  if (lastEntry >= 0) {
    lines.splice(lastEntry + 1, 0, entry);
    return lines.join("\n");
  }
  const head = text === "" ? "" : text.endsWith("\n") ? `${text}\n` : `${text}\n\n`;
  return `${head}[${group}]\n${entry}\n`;
}

/** The user's config folder, as an app finds it: `XDG_CONFIG_HOME` when it is absolute, else `.config` in the home. */
export function configHome(env: NodeJS.ProcessEnv = process.env): string {
  const xdg = env.XDG_CONFIG_HOME?.trim();
  if (xdg && isAbsolute(xdg)) return xdg;
  return join(env.HOME?.trim() || homedir(), ".config");
}

/**
 * What a Linux app's environment gains so GTK 3 finds the name: its GSettings
 * move to GLib's keyfile. The variable moves all of an app's GSettings, not
 * only the icons. The image has no dconf service, so before it a changed
 * setting was gone when the app closed and nothing is hidden. A home that
 * does keep settings in dconf (its database is there) gets no variable, and
 * its GTK 3 apps stay as they were.
 */
export function toolkitEnv(configDir: string): NodeJS.ProcessEnv {
  return existsSync(join(configDir, "dconf", "user")) ? {} : { GSETTINGS_BACKEND: "keyfile" };
}

/** The theme each toolkit is told. */
export interface ToolkitIconThemes {
  /** For GTK 3, whose windows stay light in both modes. */
  gtk3: string;
  /** For GTK 4, whose windows follow the desktop's mode. */
  gtk4: string;
}

/** The themes of a stored appearance dotfile, by toolkit: the light variant for GTK 3, the mode's for GTK 4. */
export function toolkitIconThemes(raw: string | null | undefined): ToolkitIconThemes {
  return { gtk3: iconThemeName(raw, "light"), gtk4: iconThemeName(raw) };
}

/** Each file a toolkit reads the theme's name from, with the one entry that names it. */
function toolkitFiles(
  configDir: string,
  names: ToolkitIconThemes,
): { file: string; group: string; key: string; value: string }[] {
  const gtk = { group: "Settings", key: "gtk-icon-theme-name" };
  return [
    {
      file: join(configDir, "glib-2.0", "settings", "keyfile"),
      group: "org/gnome/desktop/interface",
      key: "icon-theme",
      value: `'${names.gtk3}'`,
    },
    { file: join(configDir, "gtk-3.0", "settings.ini"), ...gtk, value: names.gtk3 },
    { file: join(configDir, "gtk-4.0", "settings.ini"), ...gtk, value: names.gtk4 },
  ];
}

/**
 * Write each toolkit's theme into its files under `configDir`, and
 * answer the files that could not be written, each with its reason. One
 * failing file doesn't stop the others.
 *
 * A file is written beside itself and renamed over the old one, so an app
 * that reads it meanwhile gets the old text or the new, never half of one;
 * GLib's keyfile backend watches the file and a running GTK 3 app follows. A
 * link is followed, so the file it points at changes and the link stays. A
 * file that names the theme already is left alone, and no app is woken. The
 * text is read and written byte for byte (Latin-1), so a line that isn't
 * UTF-8 survives.
 */
export function writeIconTheme(configDir: string, names: ToolkitIconThemes): string[] {
  const failed: string[] = [];
  for (const { file, group, key, value } of toolkitFiles(configDir, names)) {
    try {
      setKeyInFile(file, group, key, value);
    } catch (e) {
      failed.push(`${file}: ${(e as Error).message}`);
    }
  }
  return failed;
}

/** How often a file that keeps changing under us is started over before we give up. */
const ROUNDS = 3;

/** A file as one look finds it: where it really is, its text and its permissions. A missing file has none. */
interface Look {
  target: string;
  text: string;
  mode?: number;
}

function lookAt(file: string): Look {
  if (!existsSync(file)) return { target: file, text: "" };
  const target = realpathSync(file);
  const mode = statSync(target).mode & 0o777;
  // the text last, so nothing but the rename follows the second read
  return { target, mode, text: readFileSync(target, "latin1") };
}

const sameLook = (a: Look, b: Look) => a.target === b.target && a.text === b.text && a.mode === b.mode;

/**
 * Set one key of one file. An app that saves a setting replaces the whole
 * file, as we do, so the file is looked at again just before the rename: when
 * it isn't the one that was read, the copy is thrown away and the work starts
 * over from the new text. GLib takes no lock, so ours would hold nobody back.
 */
function setKeyInFile(file: string, group: string, key: string, value: string): void {
  for (let round = 0; round < ROUNDS; round++) {
    const seen = lookAt(file);
    const after = withKey(seen.text, group, key, value);
    if (after === seen.text) return;
    if (seen.mode === undefined) mkdirSync(dirname(file), { recursive: true });
    const beside = `${seen.target}.${process.pid}.tmp`;
    try {
      writeFileSync(beside, after, "latin1");
      if (seen.mode !== undefined) chmodSync(beside, seen.mode);
      if (sameLook(seen, lookAt(file))) {
        renameSync(beside, seen.target);
        return;
      }
    } finally {
      rmSync(beside, { force: true });
    }
  }
  throw new Error(`it changed ${ROUNDS} times while its icon theme was written`);
}
