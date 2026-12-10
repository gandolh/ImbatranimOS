import { useCallback, useEffect, useRef, useState } from "react";
import dayjs from "dayjs";
import { ArrowLeft, Monitor, Palette, Plus, Search, Trash2, X } from "lucide-react";
import { Button, ScrollArea, Toggle, cn, useConfirm } from "@imbatranim/ui";
import {
  useCreateStickyNoteMutation,
  useDeleteStickyNoteMutation,
  useStickyNotesQuery,
  useUpdateStickyNoteMutation,
} from "./queries/stickyNotesQueries";
import { useStickyNoteEditorStore } from "./stickyNoteEditorStore";
import { COLOR_OPTIONS, COLOR_SWATCH, notePreview } from "./noteStyle";
import type { NoteColor, StickyNote } from "./types";

const SAVE_DEBOUNCE_MS = 800;
const SAVED_FLASH_MS = 1500;

function NoteEditor({ noteId, windowId }: { noteId: number; windowId: string }) {
  const { data: notes } = useStickyNotesQuery();
  const note = notes?.find((n) => n.id === noteId);
  const update = useUpdateStickyNoteMutation();
  const clearEditor = useStickyNoteEditorStore((s) => s.clearEditor);

  const [content, setContent] = useState(note?.content ?? "");
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<string | null>(null);
  const latest = useRef({ noteId, update });
  useEffect(() => {
    latest.current = { noteId, update };
  });

  const [prevNoteId, setPrevNoteId] = useState(note?.id);
  if (note && note.id !== prevNoteId) {
    setPrevNoteId(note.id);
    setContent(note.content);
  }

  const handleChange = useCallback(
    (value: string) => {
      setContent(value);
      pending.current = value;
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => {
        debounceRef.current = null;
        pending.current = null;
        update.mutate(
          { id: noteId, patch: { content: value } },
          {
            onSuccess: () => {
              setSavedAt(Date.now());
              setTimeout(() => setSavedAt(null), SAVED_FLASH_MS);
            },
          },
        );
      }, SAVE_DEBOUNCE_MS);
    },
    [noteId, update],
  );

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      if (pending.current !== null) {
        latest.current.update.mutate({
          id: latest.current.noteId,
          patch: { content: pending.current },
        });
        pending.current = null;
      }
    };
  }, []);

  const showSaved = savedAt !== null;

  return (
    <div className="bg-surface-container-lowest flex h-full flex-col">
      <div className="border-outline-variant flex shrink-0 flex-wrap items-center justify-between gap-1 border-b px-2 py-1">
        <Button variant="ghost" size="sm" className="gap-1" onClick={() => clearEditor(windowId)}>
          <ArrowLeft size={12} strokeWidth={2} />
          <span>Back</span>
        </Button>
        <div className="flex items-center gap-1">
          <span
            className={cn(
              "font-ui text-on-surface-variant text-label transition-opacity duration-300",
              showSaved ? "opacity-100" : "opacity-0",
            )}
          >
            Saved
          </span>
          <Toggle
            aria-label="Change colour"
            pressed={paletteOpen}
            onPressedChange={setPaletteOpen}
            title="Change colour"
            render={<Button variant="ghost" size="sm" />}
          >
            <Palette size={12} strokeWidth={2} />
          </Toggle>
          {note && (
            <Button
              variant={note.onDesktop ? "default" : "ghost"}
              size="sm"
              className="gap-1"
              title={note.onDesktop ? "Take off the desktop" : "Put this note on the desktop"}
              onClick={() => update.mutate({ id: note.id, patch: { onDesktop: !note.onDesktop } })}
            >
              <Monitor size={12} strokeWidth={2} />
              {note.onDesktop ? "On desktop" : "To desktop"}
            </Button>
          )}
        </div>
      </div>

      {paletteOpen && note && (
        <ColorRow
          value={note.color}
          onPick={(color) => {
            update.mutate({ id: note.id, patch: { color } });
            setPaletteOpen(false);
          }}
        />
      )}

      <textarea
        className="font-content text-on-surface placeholder:text-on-surface-variant focus-visible:ring-primary text-subhead flex-1 resize-none bg-transparent p-3 outline-none focus-visible:ring-2 focus-visible:ring-inset"
        value={content}
        onChange={(e) => handleChange(e.target.value)}
        placeholder="Start typing…"
        spellCheck={false}
      />
    </div>
  );
}

function ColorRow({ value, onPick }: { value: NoteColor | null; onPick: (color: NoteColor | null) => void }) {
  return (
    <div className="border-outline-variant flex shrink-0 items-center gap-1.5 border-b px-2 py-1.5">
      <span className="font-ui text-on-surface-variant text-label">Colour</span>
      <button
        type="button"
        onClick={() => onPick(null)}
        aria-label="Default colour"
        className={cn(
          "focus-visible:ring-primary rounded-small bg-surface-container h-4 w-4 border outline-none focus-visible:ring-2 focus-visible:ring-inset",
          value === null ? "border-on-surface" : "border-outline-variant",
        )}
      />
      {COLOR_OPTIONS.map((color) => (
        <button
          key={color}
          type="button"
          onClick={() => onPick(color)}
          aria-label={color}
          className={cn(
            "focus-visible:ring-primary rounded-small h-4 w-4 border outline-none focus-visible:ring-2 focus-visible:ring-inset",
            COLOR_SWATCH[color],
            value === color ? "border-on-surface" : "border-outline-variant",
          )}
        />
      ))}
    </div>
  );
}

function NoteList({ windowId }: { windowId: string }) {
  const { data: notes, isPending } = useStickyNotesQuery();
  const create = useCreateStickyNoteMutation();
  const update = useUpdateStickyNoteMutation();
  const remove = useDeleteStickyNoteMutation();
  const setEditor = useStickyNoteEditorStore((s) => s.setEditor);
  const { confirm, confirmDialog } = useConfirm();
  const [query, setQuery] = useState("");

  async function handleDelete(note: StickyNote) {
    const ok = await confirm({
      title: "Delete note",
      message: `Delete “${notePreview(note.content)}”? This cannot be undone.`,
      destructive: true,
    });
    if (ok) remove.mutate(note.id);
  }

  function handleNewNote() {
    create.mutate({}, { onSuccess: (note) => setEditor(windowId, note.id) });
  }

  const all = notes ?? [];
  const needle = query.trim().toLowerCase();
  const visible = needle === "" ? all : all.filter((n) => n.content.toLowerCase().includes(needle));
  const placedCount = all.filter((n) => n.onDesktop).length;

  return (
    <div className="bg-surface-container-lowest flex h-full flex-col">
      <div className="border-outline-variant flex shrink-0 flex-wrap items-center gap-1.5 border-b px-2 py-1.5">
        <Button variant="primary" size="sm" className="gap-1" onClick={handleNewNote}>
          <Plus size={12} strokeWidth={2} />
          New note
        </Button>
        <div className="rounded-control border-outline-variant bg-surface-container-lowest flex min-w-0 flex-1 items-center gap-1 border px-1.5">
          <Search size={11} className="text-on-surface-variant shrink-0" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") setQuery("");
            }}
            placeholder="Search notes…"
            aria-label="Search notes"
            className="font-content text-on-surface placeholder:text-on-surface-variant focus-visible:ring-primary text-control min-w-0 flex-1 bg-transparent py-1 outline-none focus-visible:ring-2 focus-visible:ring-inset"
          />
          {query !== "" && (
            <Button variant="ghost" size="sm" aria-label="Clear search" onClick={() => setQuery("")}>
              <X size={11} />
            </Button>
          )}
        </div>
      </div>

      {isPending ? (
        <div className="font-ui text-on-surface-variant text-control flex flex-1 items-center justify-center">
          Loading…
        </div>
      ) : visible.length === 0 ? (
        <div className="font-ui text-on-surface-variant text-control flex flex-1 items-center justify-center px-6 text-center">
          {needle === "" ? "No sticky notes yet" : `Nothing matches “${query.trim()}”`}
        </div>
      ) : (
        <ScrollArea className="min-h-0 flex-1">
          {visible.map((note) => (
            <NoteRow
              key={note.id}
              note={note}
              onOpen={() => setEditor(windowId, note.id)}
              onToggleDesktop={() => update.mutate({ id: note.id, patch: { onDesktop: !note.onDesktop } })}
              onDelete={() => void handleDelete(note)}
            />
          ))}
        </ScrollArea>
      )}

      <div className="border-outline-variant bg-surface-container-low text-on-surface-variant text-label flex h-5 shrink-0 items-center gap-1 border-t px-2">
        {all.length} note{all.length === 1 ? "" : "s"} · {placedCount} on the desktop
      </div>
      {confirmDialog}
    </div>
  );
}

function NoteRow({
  note,
  onOpen,
  onToggleDesktop,
  onDelete,
}: {
  note: StickyNote;
  onOpen: () => void;
  onToggleDesktop: () => void;
  onDelete: () => void;
}) {
  const date = dayjs(note.createdAt).format("MMM D, YYYY");

  return (
    <div className="group border-outline-variant flex items-center gap-1 border-b pr-1">
      <button
        type="button"
        onClick={onOpen}
        className="hover:bg-surface-container-low focus-visible:ring-primary flex min-w-0 flex-1 items-center gap-2 px-3 py-2 text-left focus-visible:ring-2 focus-visible:outline-none"
      >
        <span
          aria-hidden="true"
          className={cn("h-6 w-1 shrink-0", note.color ? COLOR_SWATCH[note.color] : "bg-outline-variant")}
        />
        <span className="min-w-0 flex-1">
          <span className="font-content text-on-surface text-body block truncate">{notePreview(note.content)}</span>
          <span className="font-ui text-on-surface-variant text-label mt-0.5 block">
            {date}
            {note.onDesktop && " · on the desktop"}
          </span>
        </span>
      </button>

      <Toggle
        pressed={note.onDesktop}
        onPressedChange={onToggleDesktop}
        aria-label={note.onDesktop ? "Take off the desktop" : "Put on the desktop"}
        title={note.onDesktop ? "Take off the desktop" : "Put on the desktop"}
        render={<Button variant="ghost" size="sm" />}
        className={cn(
          "[@media(hover:none)_and_(pointer:coarse)]:size-target shrink-0",
          note.onDesktop
            ? "text-primary"
            : "opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)_and_(pointer:coarse)]:opacity-100",
        )}
      >
        <Monitor size={12} strokeWidth={2} />
      </Toggle>
      <Button
        variant="ghost"
        size="sm"
        onClick={onDelete}
        aria-label={`Delete ${notePreview(note.content)}`}
        title="Delete note"
        className="hover:text-error [@media(hover:none)_and_(pointer:coarse)]:size-target shrink-0 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)_and_(pointer:coarse)]:opacity-100"
      >
        <Trash2 size={12} strokeWidth={2} />
      </Button>
    </div>
  );
}

export function StickyNotes({ windowId }: { windowId: string }) {
  const noteId = useStickyNoteEditorStore((s) => s.editorMap[windowId]);

  if (noteId !== undefined) {
    return <NoteEditor noteId={noteId} windowId={windowId} />;
  }

  return <NoteList windowId={windowId} />;
}
