import {
  blankFile,
  canPasteInto,
  fileClipboard,
  nameProblem,
  queryClient,
  TEMPLATES_DIR,
  type NewItemPlan,
  type TemplateEntry,
} from "@imbatranim/ui";
import { api } from "../../../lib/axios";
import { useDesktopStore } from "../../store/desktopStore";
import { notify } from "../../store/notificationStore";
import {
  DESKTOP_DIR,
  DESKTOP_ROOT,
  listDesktop,
  moveFailureMessage,
  refreshDesktop,
  withLauncherName,
  type DesktopItem,
} from "./desktopFolder";

const root = DESKTOP_ROOT;
const onDesktop = (name: string) => `${DESKTOP_DIR}/${name}`;

export const untilMenuReturnsFocus = () => new Promise<void>((resolve) => setTimeout(resolve));

export async function listTemplates(): Promise<TemplateEntry[]> {
  try {
    const { data } = await api.get<TemplateEntry[]>("/files", { params: { root, path: TEMPLATES_DIR } });
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

export async function desktopNames(): Promise<string[]> {
  return (await listDesktop()).map((e) => e.name);
}

export async function createOnDesktop(plan: NewItemPlan): Promise<string> {
  const path = onDesktop(plan.name);
  if (plan.kind === "folder") {
    await api.post("/files/directory", { root, path });
  } else if (plan.kind === "copy") {
    await api.post("/files/copy", { root, from: plan.source, to: path });
  } else {
    const form = new FormData();
    form.append("root", root);
    form.append("path", path);
    form.append("file", await blankFile(plan.blank, plan.name));
    await api.post("/files/upload", form, { headers: { "Content-Type": "multipart/form-data" } });
  }
  await refreshDesktop();
  return path;
}

export async function renameOnDesktop(item: DesktopItem, answer: string): Promise<string | null> {
  const name = answer.trim();
  if (name === "" || name === (item.kind === "launcher" ? item.label : item.key)) return null;
  if (item.kind === "launcher") {
    const { data } = await api.get<{ content: string; utf8?: boolean }>("/files/content", {
      params: { root, path: item.path },
    });
    // The text of a file that isn't UTF-8 has lost letters, and a write would lose them in the file too.
    // An older server does not say, and it is taken to be text.
    if (!(data.utf8 ?? true)) throw new Error("the launcher is not UTF-8");
    await api.put("/files/content", { root, path: item.path, content: withLauncherName(data.content, name) });
  } else {
    const taken = (await desktopNames()).filter((n) => n !== item.key);
    const problem = nameProblem(name, taken, item.kind === "folder");
    if (problem) return problem;
    await api.post("/files/move", { root, from: item.path, to: onDesktop(name) });
  }
  await refreshDesktop();
  return null;
}

export async function trashOnDesktop(items: readonly DesktopItem[]): Promise<void> {
  const results = await Promise.allSettled(
    items.map((item) => api.delete("/files", { params: { root, path: item.path, trash: "1" } })),
  );
  const moved = items.filter((_, i) => results[i].status === "fulfilled");
  const failed = items.filter((_, i) => results[i].status === "rejected");
  await refreshDesktop();
  if (moved.length === 1) notify({ title: "Moved to Trash", body: moved[0].label, level: "info" });
  else if (moved.length > 1) notify({ title: `Moved ${moved.length} items to Trash`, level: "info" });
  if (failed.length > 0) {
    notify({
      title:
        failed.length === 1
          ? `Could not move "${failed[0].label}" to the Trash.`
          : `Could not move ${failed.length} items to the Trash.`,
      body: failed.length === 1 ? undefined : failed.map((f) => f.label).join(", "),
      level: "error",
    });
  }
}

export async function moveIntoFolder(items: readonly DesktopItem[], folder: DesktopItem): Promise<void> {
  const results = await Promise.allSettled(
    items.map((item) => api.post("/files/move", { root, from: item.path, to: `${folder.path}/${item.key}` })),
  );
  const moved = items.filter((_, i) => results[i].status === "fulfilled");
  const failed = items.filter((_, i) => results[i].status === "rejected");
  useDesktopStore.getState().forgetIcons(moved.map((item) => item.key));
  await refreshDesktop();
  const message = moveFailureMessage(
    failed.map((item) => item.label),
    items.length,
  );
  if (message) notify({ title: message, level: "error" });
}

/** Puts what is on the clipboard on the desktop. A copy of something that is there already gets a number. */
export async function pasteOnDesktop(): Promise<void> {
  const held = fileClipboard.get();
  if (!canPasteInto(held, root)) return;
  const cut = held.mode === "cut";
  const all = held.entries.map(({ name, path }) => ({ name, from: path, to: onDesktop(name) }));
  const steps = cut ? all.filter((s) => s.from !== s.to) : all;
  if (steps.length === 0) {
    const title = all.length === 1 ? `\u201c${all[0].name}\u201d is already here.` : "Those items are already here.";
    notify({ title, level: "info" });
    return;
  }

  const endMove = cut ? fileClipboard.startMove(held) : null;
  const results = await Promise.allSettled(
    steps.map(({ from, to }) =>
      api.post(cut ? "/files/move" : "/files/copy", { root, from, to, ...(from === to ? { numbered: true } : {}) }),
    ),
  );
  const failed = steps.filter((_, i) => results[i].status === "rejected");
  endMove?.(new Set(failed.map((s) => s.from)));

  // Files keeps its listings under this key. The windows that show one of these folders read it again.
  const folders = new Set([DESKTOP_DIR, ...steps.map((s) => s.from.slice(0, Math.max(0, s.from.lastIndexOf("/"))))]);
  for (const dir of folders) void queryClient.invalidateQueries({ queryKey: ["fs-list", root, dir] });
  await refreshDesktop();

  const message = moveFailureMessage(
    failed.map((s) => s.name),
    steps.length,
    cut ? "move" : "paste",
  );
  if (message) notify({ title: message, level: "error" });
}
