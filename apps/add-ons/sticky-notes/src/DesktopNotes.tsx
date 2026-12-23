import { useEffect, useRef, useState } from "react";
import { useConfirm } from "@imbatranim/ui";
import { DesktopNote } from "./DesktopNote";
import { useNoteKeeper } from "./useNoteText";
import {
  useDeleteStickyNoteMutation,
  useStickyNotesQuery,
  useUpdateStickyNoteMutation,
} from "./queries/stickyNotesQueries";
import { notePreview } from "./noteStyle";

export function DesktopNotes() {
  useNoteKeeper();
  const { data: notes } = useStickyNotesQuery();
  const update = useUpdateStickyNoteMutation();
  const remove = useDeleteStickyNoteMutation();
  const { confirm, confirmDialog } = useConfirm();
  const ref = useRef<HTMLDivElement>(null);
  const [bounds, setBounds] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const measure = () => {
      const el = ref.current;
      if (el) setBounds({ width: el.clientWidth, height: el.clientHeight });
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  const placed = (Array.isArray(notes) ? notes : []).filter((note) => note.onDesktop);

  return (
    <div ref={ref} className="absolute inset-0">
      {bounds.width > 0 &&
        placed.map((note) => (
          <DesktopNote
            key={note.id}
            note={note}
            bounds={bounds}
            onPatch={(id, patch) => update.mutate({ id, patch })}
            onDelete={(target) =>
              void (async () => {
                const ok = await confirm({
                  title: "Delete note",
                  message: `Delete “${notePreview(target.content)}”? This cannot be undone.`,
                  destructive: true,
                });
                if (ok) remove.mutate(target.id);
              })()
            }
          />
        ))}
      <div className="pointer-events-auto">{confirmDialog}</div>
    </div>
  );
}
