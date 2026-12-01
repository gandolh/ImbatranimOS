import { createContext, useContext, type ReactNode } from "react";
import type { SystemHandle } from "./system";

const SystemContext = createContext<SystemHandle | null>(null);

export function SystemProvider({ system, children }: { system: SystemHandle; children: ReactNode }) {
  return <SystemContext.Provider value={system}>{children}</SystemContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useSystem(): SystemHandle {
  const system = useContext(SystemContext);
  if (system === null) {
    throw new Error("useSystem() outside a SystemProvider — app components only run mounted by the compositor.");
  }
  return system;
}
