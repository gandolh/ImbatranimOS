import type { SystemIntents } from "@imbatranim/ui";

type Associations = SystemIntents["associations"];

export type LinkTarget = { kind: "markdown" } | { kind: "app"; appId: string } | { kind: "none" };

const MARKDOWN = /\.(md|markdown)$/i;

export function baseName(path: string): string {
  const i = path.lastIndexOf("/");
  return i === -1 ? path : path.slice(i + 1);
}

export function linkTarget(assoc: Associations, path: string): LinkTarget {
  if (MARKDOWN.test(path)) return { kind: "markdown" };
  const { appId } = assoc.resolveOpener(baseName(path));
  return appId === "" ? { kind: "none" } : { kind: "app", appId };
}
