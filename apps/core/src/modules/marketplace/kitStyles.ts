const BUILD_ATTR = "data-kit-build";

const LOAD_TIMEOUT_MS = 10_000;

const settled = new WeakMap<HTMLLinkElement, Promise<void>>();

function linksOf(build: string | null): HTMLLinkElement[] {
  return [...document.head.querySelectorAll<HTMLLinkElement>(`link[${BUILD_ATTR}]`)].filter(
    (l) => build === null || l.getAttribute(BUILD_ATTR) === build,
  );
}

function watch(link: HTMLLinkElement): Promise<void> {
  return new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, LOAD_TIMEOUT_MS);
    const done = () => {
      clearTimeout(timer);
      resolve();
    };
    link.addEventListener("load", done, { once: true });
    link.addEventListener(
      "error",
      () => {
        // eslint-disable-next-line no-console -- no client logger yet (2026-11-11)
        console.warn(`[marketplace] a kit app's stylesheet did not load: ${link.href}`);
        done();
      },
      { once: true },
    );
  });
}

/**
 * Put `hrefs` in the page for `build` (`<descriptor id>@<build id>`), once:
 * a link already there for that build is reused. Resolves when every one has
 * loaded or failed, so a window can wait for its styles before it renders.
 */
export function addKitStyles(build: string, hrefs: readonly string[]): Promise<void> {
  const present = new Map(linksOf(build).map((l) => [l.getAttribute("href"), l]));
  const waits = hrefs.map((href) => {
    let link = present.get(href);
    if (!link) {
      link = document.createElement("link");
      link.rel = "stylesheet";
      link.setAttribute(BUILD_ATTR, build);
      link.setAttribute("href", href);
      settled.set(link, watch(link));
      document.head.append(link);
      present.set(href, link);
    }
    return settled.get(link) ?? Promise.resolve();
  });
  return Promise.all(waits).then(() => undefined);
}

/** Remove the links of every build not in `live`. The registry calls it on each sync. */
export function pruneKitStyles(live: ReadonlySet<string>): void {
  for (const link of linksOf(null)) {
    if (!live.has(link.getAttribute(BUILD_ATTR) ?? "")) link.remove();
  }
}
