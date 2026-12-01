import type { MarketplaceApp } from "../../shared/registry/marketplace";
import { apiUrl } from "./apiUrl";
import { addKitStyles } from "./kitStyles";
import { kitRefusal, protocolRefusal } from "./refusals";

const PRELOAD_ATTR = "data-kit-preload";

/**
 * Start fetching the module at `href` without evaluating it. Once per URL
 * while a fetch is in flight; the link leaves the page when it settles, and
 * the module stays in the module map. A window closed before then leaves only
 * a fetch the next window's import picks up.
 */
export function preloadModule(href: string): void {
  for (const link of document.head.querySelectorAll<HTMLLinkElement>(`link[${PRELOAD_ATTR}]`)) {
    if (link.getAttribute("href") === href) return;
  }
  const link = document.createElement("link");
  link.rel = "modulepreload";
  link.setAttribute(PRELOAD_ATTR, "");
  link.setAttribute("href", href);
  const settle = () => link.remove();
  link.addEventListener("load", settle, { once: true });
  link.addEventListener("error", settle, { once: true });
  document.head.append(link);
}

/**
 * Start a kit app's entry module and stylesheets as its window opens. A
 * refused app gets nothing (nothing is fetched or added for it),
 * nor does an app with no entry or build, which the host reports itself.
 * `build` is the app's build key (`kitBuildKey`), passed in so this file
 * needs nothing from the registry at run time.
 */
export function preloadKitApp(app: MarketplaceApp, build: string | null): void {
  if (protocolRefusal(app) ?? kitRefusal(app)) return;
  const entryPath = app.installed?.entryPath;
  if (!entryPath || !build) return;
  preloadModule(apiUrl(entryPath).href);
  void addKitStyles(
    build,
    (app.installed?.stylePaths ?? []).map((p) => apiUrl(p).href),
  );
}
