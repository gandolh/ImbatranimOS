import { inside } from "./container.mjs";
import { paced } from "./tab.mjs";

const KEY_GAP_MS = 150;
const TYPED = "the quick brown fox jumps over a lazy do";

const FIREFOX_PROFILE = inside("home/firefox");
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

export function foot(...command) {
  const options = ["--config=/dev/null", "--font=DejaVu Sans Mono:size=11", "--window-size-chars=100x30"];
  return { app: "foot", argv: ["foot", ...options, "--override=scrollback.lines=10000", ...command] };
}

export function firefox(file) {
  const size = ["--width", "1300", "--height", "860"];
  return {
    app: "firefox",
    argv: ["firefox", "--no-remote", "--profile", FIREFOX_PROFILE, ...size, `file://${inside(file)}`],
    file: `${FIREFOX_PROFILE}/user.js`,
    text: Object.entries(PREFS)
      .map(([name, value]) => `user_pref(${JSON.stringify(name)}, ${JSON.stringify(value)});\n`)
      .join(""),
  };
}

/** 40 keys, 150 ms apart: brief 115's rhythm, slow enough that each key's frame comes before the next key. */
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

export function saw(run, app, encoding, atLeast) {
  const count = run.frames[app]?.encodings[encoding] ?? 0;
  return count >= atLeast ? null : `${count} ${encoding} pieces from ${app}, expected ${atLeast}`;
}
