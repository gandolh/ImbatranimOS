import { useCallback, useRef, useState } from "react";
import { NO_MODIFIERS, withModifiers, type Modifiers } from "../lib/extraKeys";

/**
 * Ctrl and Alt as a touch screen's sticky keys: a tap arms one for the next key, a second tap cancels it. `apply`
 * changes the next key's bytes on their way to the shell and lets go; bytes that are not one key pass untouched.
 */
export function useStickyModifiers() {
  const [armed, setArmed] = useState<Modifiers>(NO_MODIFIERS);
  const armedRef = useRef<Modifiers>(NO_MODIFIERS);

  const set = useCallback((next: Modifiers) => {
    armedRef.current = next;
    setArmed(next);
  }, []);

  const toggle = useCallback(
    (mod: keyof Modifiers) => set({ ...armedRef.current, [mod]: !armedRef.current[mod] }),
    [set],
  );

  const release = useCallback(() => {
    if (armedRef.current.ctrl || armedRef.current.alt) set(NO_MODIFIERS);
  }, [set]);

  const apply = useCallback(
    (data: string) => {
      const mods = armedRef.current;
      if (!mods.ctrl && !mods.alt) return data;
      const out = withModifiers(data, mods);
      if (out === null) return data;
      set(NO_MODIFIERS);
      return out;
    },
    [set],
  );

  return { armed, toggle, release, apply };
}
