import { setTimeout as sleep } from "node:timers/promises";
import { firefox, wheelThereAndBack } from "../rendering/apps.mjs";
import { files } from "../rendering/prepare.mjs";

export const name = "firefox-scroll";
export const what = "Wheel scroll in Firefox";
export const app = "firefox";
export const apps = ["firefox"];
/** 40 notches down and 40 up, then half a second for Firefox's smooth scrolling to end inside the window. */
export const seconds = 6.5;

export async function open(desk) {
  const window = await desk.open(firefox(files.page), /long page/);
  await desk.tab.click(window, 600, 500);
  return window;
}

export async function measure({ tab }) {
  await wheelThereAndBack(tab, 40, 75, 120);
  await sleep(500);
}

export const complaint = (run) => (run.frames.firefox?.count >= 60 ? null : "Firefox hardly scrolled");
