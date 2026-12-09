import type { ReactNode, SyntheticEvent } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ClipboardPaste } from "lucide-react";
import { Button, Toggle } from "@imbatranim/ui";
import { useTouchOnly } from "./hooks/useTouchOnly";
import type { ExtraKey, Modifiers } from "./lib/extraKeys";

const KEY = "rounded-small h-target min-w-0 flex-1 justify-center px-0 py-0 text-body";

// A key takes no focus, so the terminal keeps it and the phone's keyboard stays up.
const keepFocus = (e: SyntheticEvent) => e.preventDefault();

/**
 * The keys a phone's keyboard lacks, under the Terminal on a touch-only screen, as Termux's extra keys: Esc, Tab, a
 * sticky Ctrl and Alt, the four arrows and Paste. With a mouse there is no row.
 */
export function ExtraKeys({
  armed,
  onToggle,
  onKey,
  onPaste,
}: {
  armed: Modifiers;
  onToggle: (mod: keyof Modifiers) => void;
  onKey: (key: ExtraKey) => void;
  onPaste: () => void;
}) {
  const touchOnly = useTouchOnly();
  if (!touchOnly) return null;

  const key = (id: ExtraKey, name: string, face: ReactNode = name) => (
    <Button className={KEY} aria-label={name} onClick={() => onKey(id)}>
      {face}
    </Button>
  );
  const modifier = (mod: keyof Modifiers, name: string) => (
    <Toggle
      pressed={armed[mod]}
      onPressedChange={() => onToggle(mod)}
      aria-label={name}
      render={<Button variant={armed[mod] ? "selected" : "default"} className={KEY} />}
    >
      {name}
    </Toggle>
  );

  return (
    <div
      role="group"
      aria-label="Extra keys"
      className="border-outline-variant bg-surface-container flex shrink-0 touch-manipulation gap-0.5 border-t p-0.5 select-none"
      onPointerDown={keepFocus}
      onMouseDown={keepFocus}
    >
      {key("escape", "Esc")}
      {key("tab", "Tab")}
      {modifier("ctrl", "Ctrl")}
      {modifier("alt", "Alt")}
      {key("left", "Left", <ArrowLeft size={16} />)}
      {key("up", "Up", <ArrowUp size={16} />)}
      {key("down", "Down", <ArrowDown size={16} />)}
      {key("right", "Right", <ArrowRight size={16} />)}
      <Button className={KEY} aria-label="Paste" onClick={onPaste}>
        <ClipboardPaste size={16} />
      </Button>
    </div>
  );
}
