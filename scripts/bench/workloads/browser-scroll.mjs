import { setTimeout as sleep } from "node:timers/promises";
import { browser, wheelThereAndBack } from "../rendering/apps.mjs";
import { files } from "../rendering/prepare.mjs";

export const name = "browser-scroll";
export const what = "Wheel scroll in the browser";
export const apps = ["browser"];
/** 40 notches down and 40 up, then half a second for the browser's smooth scrolling to end inside the window. */
export const seconds = 6.5;

export async function open(desk) {
  const window = await desk.open(browser(desk, files.page), /long page/);
  await desk.tab.click(window, 600, 500);
  return window;
}

export async function measure({ tab }) {
  await wheelThereAndBack(tab, 40, 75, 120);
  await sleep(500);
}

export const complaint = (run) => (run.frames.browser?.count >= 60 ? null : "the browser hardly scrolled");
