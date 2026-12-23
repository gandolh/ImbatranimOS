import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import { queryClient, useSystem, type SystemHandle } from "@imbatranim/ui";
import { updateStickyNote } from "./api/stickyNotesApi";
import { NOTES_KEY } from "./queries/notesKey";
import { reportFailure } from "./queries/reportFailure";
import type { StickyNote } from "./types";

/*
 * The text of a note while it is being typed. One draft per note, shared by every
 * editor of it (the desktop note and the window), so there is one writer: at most
 * one save of a note is under way, and what was typed last is what arrives last.
 * A draft exists only while the server may not have the text; without one, an
 * editor shows what the list holds. It lives outside React because a save has to
 * be tried again after the window that typed it has closed.
 */

const SAVE_DEBOUNCE_MS = 800;
const RETRY_DELAYS_MS = [2000, 4000, 8000, 15000];
/** The server's limit on the content of a note. */
const MAX_CONTENT = 10_000;
/** Answers that say no to this text, however often it is sent. */
const REFUSED = [400, 413];

/** Counted as the server counts: a surrogate pair or a character with a variation selector is one. */
function overLimit(text: string): boolean {
  if (text.length <= MAX_CONTENT) return false;
  const pairs = text.match(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g)?.length ?? 0;
  const selectors = text.match(/[^\uFE0F\uFE0E][\uFE0F\uFE0E]/g)?.length ?? 0;
  return text.length - pairs - selectors > MAX_CONTENT;
}

type Draft = {
  text: string;
  timer: ReturnType<typeof setTimeout> | null;
  /** An ordinary save is under way. */
  saving: boolean;
  /** The text a `keepalive` request is carrying, if one is under way. */
  leaving: string | null;
  failures: number;
  /** The text the server refused: it isn't sent again. */
  refused: string | null;
  /** The note is being deleted: nothing is sent until that is known. */
  held: boolean;
};

const drafts = new Map<number, Draft>();
const listeners = new Set<(savedId?: number) => void>();

/** Saves go through the desktop layer's handle where there is one: a window's stops working when it closes. */
let keeper: SystemHandle | null = null;
const editors: SystemHandle[] = [];
let lastSender: SystemHandle | null = null;
let watchingPage = false;

const sender = () => keeper ?? editors.at(-1) ?? lastSender;
const emit = (savedId?: number) => {
  guardLeaving();
  listeners.forEach((listener) => listener(savedId));
};

function stopTimer(draft: Draft): void {
  if (draft.timer !== null) clearTimeout(draft.timer);
  draft.timer = null;
}

function wait(id: number, draft: Draft, ms: number): void {
  stopTimer(draft);
  draft.timer = setTimeout(() => {
    draft.timer = null;
    void save(id);
  }, ms);
}

/** Sending it would only be refused. */
const unsendable = (draft: Draft) => draft.text === draft.refused || overLimit(draft.text);

const askBeforeLeaving = (event: BeforeUnloadEvent) => event.preventDefault();

/** Text that won't be sent is lost with the page, so the browser asks first, as for an unsaved file. */
function guardLeaving(): void {
  // Adding a listener twice adds it once.
  if ([...drafts.values()].some(unsendable)) window.addEventListener("beforeunload", askBeforeLeaving);
  else window.removeEventListener("beforeunload", askBeforeLeaving);
}

/** The server has `sent`: the list takes it over, and the draft goes if nothing was typed since. */
async function saved(id: number, draft: Draft, sent: string): Promise<void> {
  draft.failures = 0;
  // A read that started before the save would bring the old text back.
  await queryClient.cancelQueries({ queryKey: NOTES_KEY });
  queryClient.setQueryData<StickyNote[]>(NOTES_KEY, (old) =>
    old?.map((note) => (note.id === id ? { ...note, content: sent } : note)),
  );
  if (draft.text === sent && drafts.get(id) === draft) {
    stopTimer(draft);
    drafts.delete(id);
  }
  emit(id);
  void queryClient.invalidateQueries({ queryKey: NOTES_KEY });
}

async function save(id: number): Promise<void> {
  const draft = drafts.get(id);
  const system = sender();
  if (!draft || !system || draft.held || draft.saving || draft.leaving !== null || unsendable(draft)) return;
  stopTimer(draft);
  const sent = draft.text;
  draft.saving = true;
  try {
    await updateStickyNote(system.http, id, { content: sent });
    await saved(id, draft, sent);
    draft.saving = false;
    // Typed meanwhile, and its pause is already over.
    if (drafts.get(id) === draft && draft.timer === null) void save(id);
  } catch (err) {
    draft.saving = false;
    if (drafts.get(id) !== draft) return;
    draft.failures += 1;
    if (draft.failures === 1) reportFailure(system, "save that note");
    // A note that no longer exists keeps its text on screen and is not tried again.
    const status = (err as { response?: { status?: number } }).response?.status ?? 0;
    if (REFUSED.includes(status)) draft.refused = sent;
    if (status !== 404 && !draft.held && draft.timer === null) {
      // Typed since the refused one was sent, and its pause is already over.
      if (draft.refused === sent && draft.text !== sent) void save(id);
      else if (draft.refused !== sent)
        wait(id, draft, RETRY_DELAYS_MS[Math.min(draft.failures, RETRY_DELAYS_MS.length) - 1]);
    }
    emit();
  }
}

/*
 * The page is hiding or closing: send now, on the one transport the browser
 * promises to finish. `keepalive` bodies are limited to 64 KiB, all requests
 * together. A note the server accepts (10,000 characters) fits, but not always
 * beside others; when the browser refuses one, the same text goes as an ordinary
 * request, which arrives only if the page lives on.
 */
function sendBeforeLeaving(): void {
  const base = (import.meta.env.VITE_API_URL as string | undefined) ?? "/api";
  for (const [id, draft] of drafts) {
    const sent = draft.text;
    if (draft.leaving === sent || unsendable(draft)) continue;
    draft.leaving = sent;
    const done = () => {
      if (draft.leaving === sent) draft.leaving = null;
    };
    void fetch(`${base}/sticky-notes/${id}`, {
      method: "PATCH",
      credentials: "include",
      keepalive: true,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: sent }),
    }).then(
      async (res) => {
        done();
        // With an ordinary save also under way, the order they land in is unknown:
        // that save sends the latest text again when it answers.
        if (res.ok && !draft.saving && drafts.get(id) === draft) await saved(id, draft, sent);
        if (REFUSED.includes(res.status) && drafts.get(id) === draft) {
          draft.refused = sent;
          draft.failures += 1;
          emit();
        }
        if (drafts.get(id) === draft && draft.timer === null) void save(id);
      },
      () => {
        done();
        void save(id);
      },
    );
  }
}

function watchPage(): void {
  if (watchingPage) return;
  watchingPage = true;
  window.addEventListener("pagehide", sendBeforeLeaving);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") sendBeforeLeaving();
  });
}

function type(id: number, text: string): void {
  watchPage();
  let draft = drafts.get(id);
  if (!draft) {
    draft = { text, timer: null, saving: false, leaving: null, failures: 0, refused: null, held: false };
    drafts.set(id, draft);
  }
  draft.text = text;
  draft.refused = null;
  wait(id, draft, SAVE_DEBOUNCE_MS);
  emit();
}

/** A delete of the note has started. */
export function holdNoteText(id: number): void {
  const draft = drafts.get(id);
  if (!draft) return;
  draft.held = true;
  stopTimer(draft);
}

/** The delete worked: there is nothing left to save the text to. */
export function dropNoteText(id: number): void {
  const draft = drafts.get(id);
  if (draft) stopTimer(draft);
  drafts.delete(id);
  emit();
}

/** The delete failed and the note is back: so is the saving. */
export function resumeNoteText(id: number): void {
  const draft = drafts.get(id);
  if (!draft) return;
  draft.held = false;
  void save(id);
}

/** Mounted by the desktop layer, which outlives the windows. */
export function useNoteKeeper(): void {
  const system = useSystem();
  useEffect(() => {
    keeper = system;
    return () => {
      if (keeper === system) keeper = null;
    };
  }, [system]);
}

function subscribe(onChange: () => void): () => void {
  const listener = () => onChange();
  listeners.add(listener);
  const unwatch = queryClient.getQueryCache().subscribe(listener);
  return () => {
    listeners.delete(listener);
    unwatch();
  };
}

const listed = (id: number) =>
  queryClient.getQueryData<StickyNote[]>(NOTES_KEY)?.find((note) => note.id === id)?.content ?? "";

export function useNoteText(noteId: number, onSaved?: () => void) {
  const system = useSystem();
  const text = useSyncExternalStore(subscribe, () => drafts.get(noteId)?.text ?? listed(noteId));
  const failed = useSyncExternalStore(subscribe, () => (drafts.get(noteId)?.failures ?? 0) > 0);
  const tooLong = useSyncExternalStore(subscribe, () => overLimit(drafts.get(noteId)?.text ?? ""));
  const unsaved = tooLong ? "Too long to save (10,000 characters at most)" : failed ? "Not saved yet" : null;

  const onSavedRef = useRef(onSaved);
  useEffect(() => {
    onSavedRef.current = onSaved;
  });

  useEffect(() => {
    const listener = (savedId?: number) => {
      if (savedId === noteId) onSavedRef.current?.();
    };
    listeners.add(listener);
    editors.push(system);
    lastSender = system;
    return () => {
      listeners.delete(listener);
      // An editor that closes sends what it was still waiting to send.
      const draft = drafts.get(noteId);
      if (draft && draft.timer !== null && draft.failures === 0) void save(noteId);
      editors.splice(editors.lastIndexOf(system), 1);
    };
  }, [system, noteId]);

  const setText = useCallback((value: string) => type(noteId, value), [noteId]);
  return { text, setText, unsaved };
}
