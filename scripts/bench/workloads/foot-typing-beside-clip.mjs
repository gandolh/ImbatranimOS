import { clearLine, type, wentAsVideo } from "../rendering/apps.mjs";
import * as video from "./browser-clip.mjs";
import * as typing from "./foot-typing.mjs";

export const name = "foot-typing-beside-clip";
export const what = "Typing beside the clip";
export const apps = ["foot", "browser"];
export const types = true;
export const clip = true;
/** The same 40 keys as alone, over the clip's seconds 2 to 8. */
export const seconds = typing.seconds;

/** The windows overlap: the right end of foot is clear of the browser, so the press reaches it from behind. */

export async function open(desk) {
  const film = await video.open(desk);
  await desk.tab.place(film, 0, 0);
  const terminal = await typing.open(desk);
  await desk.tab.place(terminal, 1000, 440);
  return { film, terminal };
}

export async function before(desk, { film, terminal }) {
  await video.before(desk, film);
  await desk.tab.click(terminal, -100, 300);
}

export const measure = ({ tab }) => type(tab);

export async function after(desk, { film }) {
  await clearLine(desk.tab);
  await video.after(desk, film);
}

export const complaint = (run) => typing.complaint(run) ?? wentAsVideo(run);
