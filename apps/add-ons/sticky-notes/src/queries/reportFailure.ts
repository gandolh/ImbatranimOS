import type { SystemHandle } from "@imbatranim/ui";

export function reportFailure(system: SystemHandle, action: string): void {
  system.notify({
    title: `Could not ${action}`,
    body: "The change was not saved.",
    level: "error",
  });
}
