import { clearLine, saw, type } from "../rendering/apps.mjs";
import * as clip from "./firefox-clip.mjs";
import * as typing from "./foot-typing.mjs";

export const name = "foot-typing-beside-clip";
export const what = "Typing beside the clip";
export const app = "foot";
export const apps = ["foot", "firefox"];
export const types = true;
/** The same 40 keys as alone, over the clip's seconds 2 to 8. */
export const seconds = typing.seconds;

/** The windows overlap: 800 into foot is right of Firefox, so the press reaches it when Firefox is in front. */

export async function open(desk) {
  const video = await clip.open(desk);
  await desk.tab.place(video, 0, 0);
  const terminal = await typing.open(desk);
  await desk.tab.place(terminal, 1000, 440);
  return { video, terminal };
}

export async function before(desk, { video, terminal }) {
  await clip.before(desk, video);
  await desk.tab.click(terminal, 800, 300);
}

export const measure = ({ tab }) => type(tab);

export async function after(desk, { video }) {
  await clearLine(desk.tab);
  await clip.after(desk, video);
}

export const complaint = (run) => typing.complaint(run) ?? saw(run, "firefox", "vp8", 40);
