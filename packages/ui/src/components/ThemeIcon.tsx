import { useCallback, useLayoutEffect, useState, useSyncExternalStore, type ReactNode } from "react";

/** What came of asking for a theme's icon, by its address. No entry: not here yet. */
const answers = new Map<string, "loaded" | "failed">();
/** The mounted icon that asks for an address with a hidden image. The others wait for its answer. */
const askers = new Map<string, symbol>();
/** The address an icon shows now, by its `id`. It stays up while another variant loads. */
const shown = new Map<string, string>();
/** The loaded images, kept so the browser has their pixels at hand for the next place that draws one. */
const kept = new Map<string, HTMLImageElement>();
const listeners = new Set<() => void>();

/** Failed addresses that no 404 has settled, each with the request that asks why. They wait for the next round. */
const lost = new Map<string, AbortController>();
const RETRY_BASE_MS = 5_000;
const RETRY_MAX_MS = 60_000;
let retryDelay = RETRY_BASE_MS;
/** One timer for all of `lost`, so a full folder is one round. */
let retryTimer: ReturnType<typeof setTimeout> | undefined;

function changed(): void {
  for (const listener of listeners) listener();
}

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}

/**
 * An image can't say why it failed, so a plain request asks its address once.
 * A 404 means the theme lacks the icon, and that stands. Anything else, or no
 * answer, is a lost connection.
 */
async function askWhy(url: string): Promise<void> {
  const question = new AbortController();
  lost.set(url, question);
  retryTimer ??= setTimeout(askLostAgain, retryDelay);
  try {
    const { status } = await fetch(url, { signal: question.signal });
    if (status === 404 && lost.get(url) === question) lost.delete(url);
    question.abort(); // the body is not wanted
  } catch {
    // no answer: the address stays lost
  }
}

/** Forgets that the lost addresses failed. The icons on the screen ask for theirs; one that nobody shows is left alone. */
function askLostAgain(): void {
  retryTimer = undefined;
  if (lost.size === 0) return;
  retryDelay = Math.min(retryDelay * 2, RETRY_MAX_MS);
  for (const [url, question] of lost) {
    question.abort();
    answers.delete(url);
  }
  lost.clear();
  changed();
}

function stopWaiting(): void {
  clearTimeout(retryTimer);
  retryTimer = undefined;
  retryDelay = RETRY_BASE_MS;
  for (const question of lost.values()) question.abort();
  lost.clear();
}

/**
 * Asks for every icon again: a theme may have been removed, or downloaded,
 * since it last answered. With `keepPictures` each icon shows the picture it
 * has until the new one is here. The desktop calls it when another set is
 * chosen; an app has no need to.
 */
// eslint-disable-next-line react-refresh/only-export-components
export function forgetThemeIcons({ keepPictures }: { keepPictures: boolean }): void {
  stopWaiting();
  answers.clear();
  kept.clear();
  if (!keepPictures) shown.clear();
  changed();
}

type ThemeIconProps = {
  /** Where the theme's file is, or null under the desktop's own set, which asks for nothing. */
  url: string | null;
  /** Names the icon whatever the theme and the mode, so one variant's picture can stand in for the next. */
  id: string;
  size: number | string;
  className?: string;
  /** The desktop's own drawing. */
  children: ReactNode;
};

/**
 * An icon drawn from a Linux icon theme. `children` is up while the theme's
 * file loads, for good when the theme has none, and always under the desktop's
 * own set. Many icons with one address ask for it once. An address the theme
 * lacks is not asked for again until the set changes; one that failed because
 * the connection was lost is asked for again until an answer comes.
 *
 * The picture is an `<img>` marked `data-theme-icon`, never inline: a theme
 * comes from the internet.
 */
export function ThemeIcon({ url, id, size, className, children }: ThemeIconProps) {
  const [self] = useState(() => Symbol("theme icon"));
  const state = useSyncExternalStore(
    subscribe,
    useCallback(() => {
      if (url === null) return "own";
      return answers.get(url) ?? (askers.get(url) === self ? "asking" : askers.has(url) ? "waiting" : "unasked");
    }, [url, self]),
  );
  useLayoutEffect(() => {
    if (url === null || state !== "unasked" || askers.has(url)) return;
    askers.set(url, self);
    changed();
  }, [url, state, self]);
  useLayoutEffect(
    () => () => {
      if (url === null || askers.get(url) !== self) return;
      askers.delete(url);
      changed();
    },
    [url, self],
  );

  if (url === null || state === "failed") return children;
  const answered = {
    onLoad: (event: React.SyntheticEvent<HTMLImageElement>) => {
      if (answers.get(url) === "loaded") return;
      answers.set(url, "loaded");
      retryDelay = RETRY_BASE_MS;
      shown.set(id, url);
      kept.set(url, event.currentTarget);
      askers.delete(url);
      changed();
    },
    onError: () => {
      answers.set(url, "failed");
      shown.delete(id);
      kept.delete(url);
      askers.delete(url);
      void askWhy(url);
      changed();
    },
  };
  const picture = state === "loaded" ? url : shown.get(id);
  return (
    <>
      {picture === undefined ? (
        children
      ) : (
        <img
          key={picture}
          src={picture}
          width={size}
          height={size}
          alt=""
          draggable={false}
          className={className}
          data-theme-icon=""
          {...(picture === url ? answered : {})}
        />
      )}
      {state === "asking" && picture !== url && (
        <img key={url} src={url} alt="" style={{ display: "none" }} {...answered} />
      )}
    </>
  );
}
