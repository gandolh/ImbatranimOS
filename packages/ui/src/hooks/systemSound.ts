import { useRef, useSyncExternalStore } from "react";
import { useSystem } from "../systemContext";
import type { SystemSoundState } from "../system";

const FULL: SystemSoundState = { volume: 1, muted: false };

export function useSystemSound(): SystemSoundState {
  const system = useSystem();
  const snapshot = useRef<SystemSoundState | null>(null);
  return useSyncExternalStore(
    (onChange) =>
      system.on("sound-changed", (next) => {
        snapshot.current = next;
        onChange();
      }),
    () => {
      if (snapshot.current === null) snapshot.current = system.sound?.get() ?? FULL;
      return snapshot.current;
    },
  );
}
