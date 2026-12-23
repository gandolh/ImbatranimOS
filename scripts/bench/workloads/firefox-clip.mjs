import { setTimeout as sleep } from "node:timers/promises";
import { firefox, saw } from "../rendering/apps.mjs";
import { files } from "../rendering/prepare.mjs";

const SETTLE_MS = 2000;

export const name = "firefox-clip";
export const what = "The 720p clip in Firefox";
export const app = "firefox";
export const apps = ["firefox"];
/** Always seconds 2 to 10 of the clip, about 200 frames: the host has settled on VP8 by then. */
export const seconds = 8;

export async function open(desk) {
  return desk.open(firefox(files.clipPage), /clip ready/);
}

/** The clip stands still between runs, so that the load can fall. */
export async function before({ tab }, window) {
  await tab.click(window, 300, 300);
  await tab.window("firefox", /clip playing/);
  await sleep(SETTLE_MS);
}

export const measure = () => sleep(seconds * 1000);

export async function after({ tab }, window) {
  await tab.click(window, 300, 300);
  await tab.window("firefox", /clip ready/);
}

export const complaint = (run) => saw(run, "firefox", "vp8", 60);
