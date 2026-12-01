export function webLinkTarget(uri: string): string | null {
  let url: URL;
  try {
    url = new URL(uri);
  } catch {
    return null;
  }
  return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
}

export type LinkAction =
  { kind: "refuse" } | { kind: "open"; href: string } | { kind: "ask"; href: string; host: string };

export function linkAction(uri: string, opts: { shownText?: string; canHover: boolean }): LinkAction {
  const href = webLinkTarget(uri);
  if (href === null) return { kind: "refuse" };
  const shown = opts.shownText?.trim();
  if (!opts.canHover && shown !== undefined && shown !== uri && shown !== href) {
    return { kind: "ask", href, host: new URL(href).host };
  }
  return { kind: "open", href };
}
