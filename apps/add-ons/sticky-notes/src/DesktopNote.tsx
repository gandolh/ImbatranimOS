import { useCallback, useEffect, useRef, useState } from "react";
import { GripHorizontal, Palette, Trash2, X } from "lucide-react";
import { Toggle, cn } from "@imbatranim/ui";
import { COLOR_OPTIONS, COLOR_SWATCH, noteColorClass } from "./noteStyle";
import { clampNote, fitToDesktop } from "./noteGeometry";
import { usePointerDrag } from "./usePointerDrag";
import type { NoteColor, StickyNote, StickyNotePatch } from "./types";

const SAVE_DEBOUNCE_MS = 800;

type DesktopNoteProps = {
  note: StickyNote;
  bounds: { width: number; height: number };
  onPatch: (id: number, patch: StickyNotePatch) => void;
  onDelete: (note: StickyNote) => void;
};

export function DesktopNote({ note, bounds, onPatch, onDelete }: DesktopNoteProps) {
  const [preview, setPreview] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [content, setContent] = useState(note.content);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<string | null>(null);
  const latest = useRef({ id: note.id, onPatch });
  useEffect(() => {
    latest.current = { id: note.id, onPatch };
  });

  const [prevContent, setPrevContent] = useState(note.content);
  if (note.content !== prevContent) {
    setPrevContent(note.content);
    setContent(note.content);
  }

  const clamp = useCallback(
    (x: number, y: number, w: number, h: number) => clampNote({ x, y, w, h }, bounds),
    [bounds],
  );

  const move = usePointerDrag({
    onMove: ({ dx, dy }) => setPreview(clamp(note.x + dx, note.y + dy, note.width, note.height)),
    onCommit: ({ dx, dy }) => {
      const next = clamp(note.x + dx, note.y + dy, note.width, note.height);
      setPreview(null);
      if (next.x !== note.x || next.y !== note.y) onPatch(note.id, { x: next.x, y: next.y });
    },
  });

  const resize = usePointerDrag({
    onMove: ({ dx, dy }) => setPreview(clamp(note.x, note.y, note.width + dx, note.height + dy)),
    onCommit: ({ dx, dy }) => {
      const next = clamp(note.x, note.y, note.width + dx, note.height + dy);
      setPreview(null);
      if (next.w !== note.width || next.h !== note.height) {
        onPatch(note.id, { width: next.w, height: next.h });
      }
    },
  });

  const handleContent = useCallback(
    (value: string) => {
      setContent(value);
      pending.current = value;
      if (debounce.current) clearTimeout(debounce.current);
      debounce.current = setTimeout(() => {
        debounce.current = null;
        pending.current = null;
        onPatch(note.id, { content: value });
      }, SAVE_DEBOUNCE_MS);
    },
    [note.id, onPatch],
  );

  useEffect(
    () => () => {
      if (debounce.current) clearTimeout(debounce.current);
      if (pending.current !== null) {
        latest.current.onPatch(latest.current.id, { content: pending.current });
        pending.current = null;
      }
    },
    [],
  );

  const box = preview ?? fitToDesktop({ x: note.x, y: note.y, w: note.width, h: note.height }, bounds);
  const busy = move.dragging || resize.dragging;

  return (
    <div
      className={cn(
        "rounded-control pointer-events-auto absolute flex flex-col border shadow-sm",
        noteColorClass(note.color),
        busy && "opacity-90",
      )}
      style={{ left: box.x, top: box.y, width: box.w, height: box.h }}
    >
      <div
        {...move.handlers}
        className={cn(
          "border-outline-variant/50 [@media(hover:none)_and_(pointer:coarse)]:h-target flex h-6 shrink-0 items-center gap-1 border-b px-1",
          move.dragging ? "cursor-grabbing" : "cursor-grab",
        )}
      >
        <GripHorizontal size={12} className="text-on-surface-variant shrink-0" />
        <span className="min-w-0 flex-1" />
        <Toggle
          onPointerDown={(e) => e.stopPropagation()}
          pressed={paletteOpen}
          onPressedChange={setPaletteOpen}
          aria-label="Change colour"
          title="Change colour"
          className="text-on-surface-variant hover:text-on-surface focus-visible:ring-primary [@media(hover:none)_and_(pointer:coarse)]:size-target flex shrink-0 items-center justify-center p-0.5 focus-visible:ring-2 focus-visible:ring-inset [@media(hover:none)_and_(pointer:coarse)]:p-0"
        >
          <Palette size={11} />
        </Toggle>
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => onPatch(note.id, { onDesktop: false })}
          aria-label="Take off the desktop"
          title="Take off the desktop (the note is kept)"
          className="text-on-surface-variant hover:text-on-surface focus-visible:ring-primary [@media(hover:none)_and_(pointer:coarse)]:size-target flex shrink-0 items-center justify-center p-0.5 outline-none focus-visible:ring-2 focus-visible:ring-inset [@media(hover:none)_and_(pointer:coarse)]:p-0"
        >
          <X size={11} />
        </button>
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => onDelete(note)}
          aria-label="Delete note"
          title="Delete note"
          className="text-on-surface-variant hover:text-error focus-visible:ring-primary [@media(hover:none)_and_(pointer:coarse)]:size-target flex shrink-0 items-center justify-center p-0.5 outline-none focus-visible:ring-2 focus-visible:ring-inset [@media(hover:none)_and_(pointer:coarse)]:p-0"
        >
          <Trash2 size={11} />
        </button>
      </div>

      {paletteOpen && (
        <div className="border-outline-variant/50 flex shrink-0 flex-wrap items-center gap-1 border-b px-1 py-1">
          <button
            type="button"
            onClick={() => {
              onPatch(note.id, { color: null });
              setPaletteOpen(false);
            }}
            aria-label="Default colour"
            className={cn(
              "focus-visible:ring-primary rounded-small bg-surface-container h-4 w-4 border outline-none focus-visible:ring-2 focus-visible:ring-inset",
              note.color === null ? "border-on-surface" : "border-outline-variant",
            )}
          />
          {COLOR_OPTIONS.map((color: NoteColor) => (
            <button
              key={color}
              type="button"
              onClick={() => {
                onPatch(note.id, { color });
                setPaletteOpen(false);
              }}
              aria-label={color}
              className={cn(
                "focus-visible:ring-primary rounded-small h-4 w-4 border outline-none focus-visible:ring-2 focus-visible:ring-inset",
                COLOR_SWATCH[color],
                note.color === color ? "border-on-surface" : "border-outline-variant",
              )}
            />
          ))}
        </div>
      )}

      <textarea
        value={content}
        onChange={(e) => handleContent(e.target.value)}
        placeholder="Start typing…"
        spellCheck={false}
        aria-label="Note text"
        className="font-content text-on-surface placeholder:text-on-surface-variant focus-visible:ring-primary text-control min-h-0 flex-1 resize-none bg-transparent p-1.5 outline-none focus-visible:ring-2 focus-visible:ring-inset"
      />

      <div
        {...resize.handlers}
        aria-hidden="true"
        className="absolute right-0 bottom-0 h-3 w-3 cursor-nwse-resize"
        style={{
          ...resize.handlers.style,
          background: "linear-gradient(135deg, transparent 50%, var(--k-outline-variant) 50%)",
        }}
      />
    </div>
  );
}
