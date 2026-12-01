import type { OpenerResolution, SystemIntents } from "@imbatranim/ui";

export type Associations = SystemIntents["associations"];

export type Resolution = OpenerResolution;

export function resolveOpen(assoc: Associations, fileName: string): Resolution {
  return assoc.resolveOpener(fileName);
}

export function resolveOpenApp(assoc: Associations, _root: string, fileName: string): string | null {
  const { appId } = assoc.resolveOpener(fileName);
  return appId === "" ? null : appId;
}

export function openAppLabel(assoc: Associations, appId: string | null): string {
  if (!appId) return "Open";
  const name = assoc.openerName(appId);
  return name ? `Open in ${name}` : "Open";
}
