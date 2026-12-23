import { clearLine, foot, type } from "../rendering/apps.mjs";

export const name = "foot-typing";
export const what = "Typing in foot";
export const app = "foot";
export const apps = ["foot"];
export const types = true;
/** 40 keys. Ten runs give 400 delays, enough for a p95 that rests on 20 of them. */
export const seconds = 6;

export async function open(desk) {
  const window = await desk.open(foot("sh"), /./);
  await desk.tab.click(window, 300, 300);
  return window;
}

export const measure = ({ tab }) => type(tab);
export const after = ({ tab }) => clearLine(tab);
export const complaint = (run) => (run.missed > 4 ? `${run.missed} keys had no frame` : null);
