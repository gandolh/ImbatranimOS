export interface InstalledRow {
  id: string;
  ref: string;
  build_id: string;
  /** The app's directory inside the clone (`source.subdir`), POSIX, '' for the top. */
  root: string;
  /**
   * Relative to `root`. For a row with no {@link entries} (a version 1
   * descriptor's, or a URL app's): the module, whose directory is served.
   * For a version 2 descriptor's row: the build's `output`, the
   * served directory itself.
   */
  entry: string;
  /**
   * A version 2 descriptor's build: JSON, app id → that app's
   * module inside `entry`, as the build that is live produced them. Null for
   * every other row. A kit app's is an object instead of the
   * module's path: `{ entry, styles, sharedKit }`, its stylesheets and the
   * shared kit version its build was made against, with `background: true`
   * and `commandSources: true` beside them for the hooks it declared. See
   * {@link recordedBuild}.
   */
  entries: string | null;
  installed_at: number;
  /**
   * `native` for every row the OS writes now. `sandboxed` is a leftover
   * prebuilt (version 1) app from a URL, installed before that path was
   * retired: it lists as no longer supported, runs nothing and can only be
   * uninstalled.
   */
  runtime: "native" | "sandboxed";
  /**
   * A URL app's {@link AppSource}, as JSON; a native one's also carries its
   * trust record ({@link UrlTrust}) as `trust`. Null for a catalog app.
   */
  source: string | null;
  /** A URL app's `imbatranim.json`, as JSON. Null for a catalog app. */
  manifest: string | null;
}
