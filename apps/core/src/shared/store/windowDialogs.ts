/**
 * A window and the dialogs that belong to it, which act as one: a Linux app's "Save as" stays above the window it
 * belongs to, and is raised, minimised, restored and moved with it. Only a Linux app's windows have one; the desktop's
 * own apps draw their dialogs inside their windows. The store links them (`linkDialogs`) and lets no loop in.
 */

/** What the answers here need of a window. */
export type Related = {
  id: string;
  zIndex: number;
  /** The window this one is a dialog of. */
  parentId?: string;
  /** The dialog takes its parent out of use while it is open. */
  modal?: boolean;
  /** When the keyboard last went to it, among its family: a step of the store's stacking counter. */
  focusedAt?: number;
};

/** The window at the top of `id`'s chain: the one with a taskbar button. `id` itself for a window that is no dialog. */
export function taskOf(windows: readonly Related[], id: string): string {
  const parentId = windows.find((w) => w.id === id)?.parentId;
  return parentId ? taskOf(windows, parentId) : id;
}

/**
 * This window's whole family, back to front: each window comes right before its dialogs, and among the dialogs of one
 * window the last raised comes last, or the one that leads to `id`.
 */
export function dialogFamily<W extends Related>(windows: readonly W[], id: string): W[] {
  const chain = new Set<string>();
  for (let at: string | undefined = id; at; at = windows.find((w) => w.id === at)?.parentId) chain.add(at);
  const lead = (w: W) => (chain.has(w.id) ? 1 : 0);
  const withDialogs = (w: W): W[] => [
    w,
    ...windows
      .filter((d) => d.parentId === w.id)
      .sort((a, b) => lead(a) - lead(b) || a.zIndex - b.zIndex)
      .flatMap(withDialogs),
  ];
  const top = windows.find((w) => w.id === taskOf(windows, id));
  return top ? withDialogs(top) : [];
}

/** The window a press on `id` is meant for: `id`, or the modal dialog that takes it out of use, and so on up. */
export function pressTarget(windows: readonly Related[], id: string): string {
  const blockers = windows.filter((w) => w.parentId === id && w.modal).sort((a, b) => b.zIndex - a.zIndex);
  return blockers[0] ? pressTarget(windows, blockers[0].id) : id;
}

/** The one of `id`'s family that has the keyboard while the family is in front: the last it went to, or its modal dialog. */
export function keyboardHolder(windows: readonly Related[], id: string): string {
  const [first, ...rest] = dialogFamily(windows, id);
  if (!first || rest.length === 0) return id;
  const last = rest.reduce((a, b) => ((b.focusedAt ?? 0) >= (a.focusedAt ?? 0) ? b : a), first);
  return pressTarget(windows, last.id);
}

/** The windows that stand for a task: no dialogs, and each one's attention mark is on when any of its family's is. */
export function taskWindows<W extends Related & { attention?: boolean }>(windows: readonly W[]): W[] {
  return windows
    .filter((w) => !w.parentId)
    .map((w) => {
      const attention = dialogFamily(windows, w.id).some((d) => d.attention);
      return attention === Boolean(w.attention) ? w : { ...w, attention };
    });
}

/** `id`'s family on top of every other window from step `z` of the stacking counter on, and the keyboard with `id`. */
export function raiseFamily<W extends Related>(windows: readonly W[], id: string, z: number): W[] {
  const order = dialogFamily(windows, id).map((w) => w.id);
  return windows.map((w) => {
    const at = order.indexOf(w.id);
    if (at === -1) return w;
    return { ...w, zIndex: z + at, ...(w.id === id && order.length > 1 ? { focusedAt: z } : {}) };
  });
}

/** Every family together, each where its front window was, on the steps the windows had already. */
export function stackFamilies<W extends Related>(windows: readonly W[]): W[] {
  const byZ = [...windows].sort((a, b) => a.zIndex - b.zIndex);
  const frontFirst: string[] = [];
  for (const w of [...byZ].reverse()) {
    if (frontFirst.includes(w.id)) continue;
    frontFirst.push(
      ...dialogFamily(windows, w.id)
        .map((d) => d.id)
        .reverse(),
    );
  }
  const steps = new Map(byZ.map((w, i) => [frontFirst[byZ.length - 1 - i], w.zIndex]));
  return windows.map((w) => ({ ...w, zIndex: steps.get(w.id) ?? w.zIndex }));
}

export type DialogLink = { id: string; parentId: string | undefined; modal: boolean };

/**
 * The windows with these links in place of the ones they have; a window no link names keeps its own. A link that would
 * close a loop is left out, since an app can send one. A window that joins a family comes to where the family's front
 * window is: its workspace, minimised or not. The same array when nothing changes.
 */
export function linkFamilies<W extends Related & { isVisible: boolean; workspaceId: number }>(
  windows: readonly W[],
  links: readonly DialogLink[],
): readonly W[] {
  const wanted = new Map(links.map((l) => [l.id, l]));
  const known = new Set(windows.map((w) => w.id));
  const parents = new Map<string, string>();
  for (const w of windows) {
    const parentId = wanted.has(w.id) ? wanted.get(w.id)?.parentId : w.parentId;
    if (w.parentId && w.parentId === parentId && known.has(w.parentId)) parents.set(w.id, w.parentId);
  }
  const leadsTo = (from: string, id: string): boolean => {
    for (let at: string | undefined = from; at; at = parents.get(at)) if (at === id) return true;
    return false;
  };
  const joined: string[] = [];
  for (const { id, parentId } of links) {
    if (!parentId || parents.has(id) || !known.has(id) || !known.has(parentId) || leadsTo(parentId, id)) continue;
    parents.set(id, parentId);
    joined.push(id);
  }

  let changed = false;
  let next = windows.map((w): W => {
    const parentId = parents.get(w.id);
    const modal = wanted.has(w.id) ? wanted.get(w.id)?.modal : w.modal;
    if (w.parentId === parentId && Boolean(w.modal) === Boolean(parentId && modal)) return w;
    changed = true;
    const { parentId: _parent, modal: _modal, ...rest } = w;
    return { ...rest, ...(parentId ? { parentId, modal: Boolean(modal) } : {}) } as W;
  });
  if (!changed) return windows;
  for (const id of joined) {
    const family = dialogFamily(next, id);
    const front = family.reduce((a, b) => (b.zIndex > a.zIndex ? b : a));
    const ids = new Set(family.map((w) => w.id));
    next = next.map((w) => (ids.has(w.id) ? { ...w, isVisible: front.isVisible, workspaceId: front.workspaceId } : w));
  }
  return joined.length > 0 ? stackFamilies(next) : next;
}
