export const SEARCH_URL = "https://www.google.com/search?q=";

const HOSTLIKE = /^[^\s/?#]+\.[^\s/?#]+(?::\d+)?(?:[/?#]\S*)?$/;

export function toAddress(input: string): string | null {
  const text = input.trim();
  if (text === "") return null;
  if (/^https?:\/\//i.test(text)) {
    try {
      return new URL(text).href;
    } catch {
      return SEARCH_URL + encodeURIComponent(text);
    }
  }
  if (!/\s/.test(text) && !/^[a-z][a-z0-9+.-]*:(?!\d)/i.test(text) && HOSTLIKE.test(text)) {
    try {
      return new URL(`https://${text}`).href;
    } catch {
      // fall through to a search
    }
  }
  return SEARCH_URL + encodeURIComponent(text);
}

export function isWebUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}
