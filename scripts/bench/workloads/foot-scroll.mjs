import { foot, wheelThereAndBack } from "../rendering/apps.mjs";
import { inside } from "../rendering/container.mjs";
import { files } from "../rendering/prepare.mjs";

export const name = "foot-scroll";
export const what = "Wheel scroll in foot";
export const app = "foot";
export const apps = ["foot"];
/** 60 notches up and 60 down, 20 a second: every run draws the same rows. */
export const seconds = 6;

export async function open(desk) {
  const window = await desk.open(foot("sh", "-c", `cat ${inside(files.scrollback)}; exec sleep 100000`), /./);
  await desk.tab.click(window, 300, 300);
  return window;
}

export const measure = ({ tab }) => wheelThereAndBack(tab, 60, 50, -120);
export const complaint = (run) => (run.frames.foot?.count >= 60 ? null : "foot hardly scrolled");
