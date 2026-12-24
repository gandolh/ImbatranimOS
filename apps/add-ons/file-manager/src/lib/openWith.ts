import type { SystemIntents } from "@imbatranim/ui";

export type Associations = SystemIntents["associations"];

export function resolveOpenApp(assoc: Associations, _root: string, fileName: string): string | null {
  const { appId } = assoc.resolveOpener(fileName);
  return appId === "" ? null : appId;
}

export function openAppLabel(assoc: Associations, appId: string | null): string {
  if (!appId) return "Open";
  const name = assoc.openerName(appId);
  return name ? `Open in ${name}` : "Open";
}
