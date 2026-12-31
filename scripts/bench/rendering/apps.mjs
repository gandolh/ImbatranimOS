import { paced } from "./tab.mjs";

const KEY_GAP_MS = 150;
const TYPED = "the quick brown fox jumps over a lazy do";
/** With no margin around the text, a key's place on the line is known: `keyDelays` finds the frame that shows it by that. */
export const TERMINAL = { columns: 100, rows: 30, prompt: "$ " };

const PREFS = {
  "browser.aboutwelcome.enabled": false,
  "browser.shell.checkDefaultBrowser": false,
  "browser.startup.homepage_override.mstone": "ignore",
  "browser.tabs.firefox-view": false,
  "browser.safebrowsing.update.enabled": false,
  "app.normandy.enabled": false,
  "app.update.auto": false,
  "datareporting.policy.dataSubmissionEnabled": false,
  "extensions.update.enabled": false,
  "network.captive-portal-service.enabled": false,
  "network.connectivity-service.enabled": false,
  "termsofuse.bypassNotification": true,
  "toolkit.telemetry.reportingpolicy.firstRun": false,
};

const CHROME_FLAGS = [
  "--ozone-platform=wayland",
  "--no-first-run",
  "--no-default-browser-check",
  "--disable-background-networking",
  "--disable-component-update",
  "--disable-sync",
  "--password-store=basic",
  // Its shadow and a notice under the address bar are in this size. The clip fits with no scrollbar.
  "--window-size=1350,930",
];

/** The browser under test, drawn inside the desktop. Firefox is the one meant, and Chrome stands in where it is not. */
export const BROWSERS = {
  firefox: {
    title: "Firefox",
    commands: ["firefox"],
    id: "firefox",
    start: (desk, command, url) => {
      const profile = desk.place.inside("home/firefox");
      const size = ["--width", "1300", "--height", "860"];
      return {
        argv: [command, "--no-remote", "--profile", profile, ...size, url],
        file: `${profile}/user.js`,
        text: Object.entries(PREFS)
          .map(([name, value]) => `user_pref(${JSON.stringify(name)}, ${JSON.stringify(value)});\n`)
          .join(""),
      };
    },
  },
  chrome: {
    title: "Chrome in place of Firefox",
    commands: ["google-chrome", "google-chrome-stable", "chromium"],
    id: "chrom",
    start: (desk, command, url) => {
      const profile = `--user-data-dir=${desk.place.inside("home/chrome")}`;
      return { argv: [command, ...CHROME_FLAGS, profile, url] };
    },
  },
};

export function findBrowser(place, wanted) {
  for (const kind of wanted ? [wanted] : Object.keys(BROWSERS)) {
    const command = BROWSERS[kind].commands.find((name) => place.hasApp(name));
    if (command) return { kind, command };
  }
  throw new Error(`no ${wanted ?? "Firefox and no Chrome"} here: install one, or choose with --browser firefox|chrome`);
}

export function browser(desk, file) {
  const { id, start } = BROWSERS[desk.browser.kind];
  return { app: "browser", id, ...start(desk, desk.browser.command, `file://${desk.place.inside(file)}`) };
}

export function foot(...command) {
  const size = `--window-size-chars=${TERMINAL.columns}x${TERMINAL.rows}`;
  const options = ["--config=/dev/null", "--font=DejaVu Sans Mono:size=11", size, "--override=scrollback.lines=10000"];
  return { app: "foot", id: "foot", argv: ["foot", ...options, ...command] };
}

/** 40 keys, 150 ms apart: brief 115's rhythm. Above half a CPU each key's frame comes before the next key. */
export function type(tab) {
  return paced(TYPED.length, KEY_GAP_MS, (i) => tab.press(TYPED[i] === " " ? "Space" : TYPED[i]));
}

export function clearLine(tab) {
  return tab.press("Control+u");
}

/** Down and back up, so that every run starts and ends at the same place. */
export function wheelThereAndBack(tab, notches, gapMs, first) {
  return paced(notches * 2, gapMs, (i) => tab.wheel(i < notches ? first : -first));
}

/** Whether the clip went as video, which is what it measures. A slow computer draws few of its pictures, and that is no fault. */
export function wentAsVideo(run) {
  const { count = 0, encodings = {} } = run.frames.browser ?? {};
  const video = encodings.vp8 ?? 0;
  return count >= 10 && video >= count / 2 ? null : `${video} of the clip's ${count} frames went as video`;
}
