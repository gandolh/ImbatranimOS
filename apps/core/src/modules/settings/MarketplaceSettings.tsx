import { required } from "../../shared/lib/required";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button, Checkbox, SHARED_KIT_VERSION, cn, useConfirm } from "@imbatranim/ui";
import { api } from "../../lib/axios";
import { openApp } from "../../shared/intents/openApp";
import { useWindowStore } from "../../shared/store/windowStore";
import { marketplaceQuery, readApps } from "../../shared/registry/followInstalls";
import {
  descriptorIdOf,
  marketplaceIcon,
  rebuildFixesKit,
  useBuiltInClashes,
  type MarketplaceApp,
  type MarketplaceListing,
} from "../../shared/registry/marketplace";
import { ConsentCard, InstallFromUrl, SourceBadge } from "./InstallFromUrl";
import { apiMessage, sourceLine, trustBadge, type Inspection } from "./urlApps";

type Problem = MarketplaceListing["problems"][number];

const JOB_LABEL: Record<NonNullable<MarketplaceApp["job"]>["state"], string> = {
  queued: "Waiting for another install…",
  fetching: "Downloading the source…",
  building: "Building…",
  failed: "Install failed",
};

function errorMessage(err: unknown): string {
  const data = (err as { response?: { data?: { message?: unknown } } }).response?.data;
  return typeof data?.message === "string" ? data.message : "No reply from the server. Try again.";
}

type Row = {
  descriptorId: string;
  /** The row's heading: the descriptor's name. */
  name: string;
  apps: MarketplaceApp[];
  /** More than the one app a version 1 descriptor is: the apps are listed under the heading. */
  suite: boolean;
};

function rowsOf(apps: MarketplaceApp[]): Row[] {
  const rows: Row[] = [];
  const byDescriptor = new Map<string, Row>();
  for (const app of apps) {
    const descriptorId = descriptorIdOf(app);
    const existing = byDescriptor.get(descriptorId);
    if (existing) {
      existing.apps.push(app);
      existing.suite = true;
      continue;
    }
    const row: Row = {
      descriptorId,
      name: app.descriptorName ?? app.name,
      apps: [app],
      suite: app.id !== descriptorId,
    };
    rows.push(row);
    byDescriptor.set(descriptorId, row);
  }
  return rows;
}

export function MarketplaceSettings({
  focusRow = null,
}: {
  /** A row to scroll to and highlight; a new `n` asks again for the same `id`. */
  focusRow?: { id: string; n: number } | null;
} = {}) {
  // Asked once here. While an install runs, the tab reads the list again by itself (`followInstalls`).
  const query = useQuery({ ...marketplaceQuery, refetchOnMount: "always" });
  const listing = query.data ?? null;
  // A new try forgets the error of the one before, and the pane goes on saying it until there is a list.
  const [lastError, setLastError] = useState(query.error);
  if (query.error && query.error !== lastError) setLastError(query.error);
  const listError = listing ? query.error : lastError;
  const [actionError, setActionError] = useState<string | null>(null);
  const error = actionError ?? (listError ? errorMessage(listError) : null);
  const [log, setLog] = useState<{ id: string; text: string } | null>(null);
  const { confirm, confirmDialog } = useConfirm();
  const clashes = useBuiltInClashes();

  const [update, setUpdate] = useState<{ id: string; inspection: Inspection } | null>(null);
  const [moved, setMoved] = useState<string | null>(null);
  const [rowNote, setRowNote] = useState<{ id: string; text: string } | null>(null);
  const noteTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const note = (id: string, text: string) => {
    setRowNote({ id, text });
    clearTimeout(noteTimer.current);
    noteTimer.current = setTimeout(() => setRowNote(null), 4000);
  };

  const checkForUpdate = async (app: MarketplaceApp) => {
    if (!app.source) return;
    setError(null);
    setMoved((id) => (id === app.id ? null : id));
    note(app.id, "Checking…");
    try {
      const { data } = await api.post<Inspection>("/marketplace/url/inspect", {
        url: app.source.url,
      });
      const discard = () =>
        void Promise.resolve(api.delete(`/marketplace/url/pending/${data.pending}`)).catch(() => {});
      if (data.id !== descriptorIdOf(app)) {
        discard();
        setRowNote(null);
        setMoved(app.id);
      } else if (data.source.commit === app.source.commit) {
        discard();
        note(app.id, "Up to date.");
      } else {
        setRowNote(null);
        setUpdate({ id: app.id, inspection: data });
      }
    } catch (err) {
      setRowNote(null);
      setError(apiMessage(err, "Could not reach that repository."));
    }
  };

  const [highlight, setHighlight] = useState<string | null>(null);
  const rowRefs = useRef(new Map<string, HTMLElement>());
  const loaded = !!listing;
  useEffect(() => {
    if (!focusRow || !loaded) return;
    const el = rowRefs.current.get(focusRow.id);
    if (!el) return;
    el.scrollIntoView?.({ block: "center", behavior: "smooth" });
    setHighlight(focusRow.id);
    const timer = setTimeout(() => setHighlight(null), 2500);
    return () => clearTimeout(timer);
  }, [focusRow, loaded]);

  /** Reads the list after a change, also when Settings has closed meanwhile. A failure is in the query already. */
  const refresh = () => readApps().catch(() => undefined);
  const setError = setActionError;

  const install = async (row: Row) => {
    try {
      await api.post(`/marketplace/apps/${row.descriptorId}/install`);
      setError(null);
    } catch (err) {
      setError(errorMessage(err));
    }
    await refresh();
  };

  /** Asks the server to forget something that failed. Nothing is lost by it, so it asks no question. */
  const forget = async (path: string) => {
    try {
      await api.delete(path);
      setError(null);
    } catch (err) {
      setError(errorMessage(err));
    }
    await refresh();
  };

  const clear = async (row: Row) => {
    await forget(`/marketplace/apps/${row.descriptorId}`);
    setLog((open) => (open?.id === row.descriptorId ? null : open));
  };

  const removeData = useRef(false);

  const uninstall = async (row: Row) => {
    const names = row.apps.map((a) => a.name).join(", ");
    removeData.current = false;
    const ok = await confirm({
      title: `Uninstall ${row.name}?`,
      message: (
        <>
          {row.suite
            ? `Its apps (${names}) go with it. The downloaded source and build are deleted, and their windows close.`
            : "Its downloaded source and build are deleted, and its window closes."}{" "}
          {row.suite
            ? "Their caches go too. Their settings and data stay for a reinstall unless you tick the box; files they saved elsewhere stay either way."
            : "Its cache goes too. Its settings and data stay for a reinstall unless you tick the box; files it saved elsewhere stay either way."}
          <span className="mt-3 block">
            <Checkbox
              label="Also remove its data"
              onCheckedChange={(checked) => {
                removeData.current = checked === true;
              }}
            />
          </span>
        </>
      ),
      confirmLabel: "Uninstall",
      destructive: true,
    });
    if (!ok) return;
    const ids = new Set(row.apps.map((a) => a.id));
    const { windows, closeWindow } = useWindowStore.getState();
    for (const w of windows) if (ids.has(w.appId)) closeWindow(w.id);
    try {
      await api.delete(`/marketplace/apps/${row.descriptorId}${removeData.current ? "?removeData=1" : ""}`);
      setError(null);
    } catch (err) {
      setError(errorMessage(err));
    }
    if (log?.id === row.descriptorId) setLog(null);
    await refresh();
  };

  const uninstallBroken = async (appId: string) => {
    const ok = await confirm({
      title: "Uninstall this app?",
      message: "Its record on this machine is damaged. Its files are deleted and its windows close.",
      confirmLabel: "Uninstall",
      destructive: true,
    });
    if (!ok) return;
    const { windows, closeWindow } = useWindowStore.getState();
    for (const w of windows) if (w.appId === appId) closeWindow(w.id);
    try {
      await api.delete(`/marketplace/apps/${appId}`);
      setError(null);
    } catch (err) {
      setError(errorMessage(err));
    }
    await refresh();
  };

  const uninstallRetired = async (p: Problem) => {
    removeData.current = false;
    const ok = await confirm({
      title: `Uninstall ${required(p.retired, "the retired app").name}?`,
      message: (
        <>
          This OS no longer runs prebuilt apps from a URL. Its downloaded files are deleted. Its settings and data stay
          unless you tick the box.
          <span className="mt-3 block">
            <Checkbox
              label="Also remove its data"
              onCheckedChange={(checked) => {
                removeData.current = checked === true;
              }}
            />
          </span>
        </>
      ),
      confirmLabel: "Uninstall",
      destructive: true,
    });
    if (!ok) return;
    try {
      await api.delete(`/marketplace/apps/${p.appId}${removeData.current ? "?removeData=1" : ""}`);
      setError(null);
    } catch (err) {
      setError(errorMessage(err));
    }
    await refresh();
  };

  const showLog = async (descriptorId: string) => {
    if (log?.id === descriptorId) return setLog(null);
    try {
      const { data } = await api.get<string>(`/marketplace/apps/${descriptorId}/log`, {
        responseType: "text",
      });
      setLog({ id: descriptorId, text: data || "Nothing logged yet." });
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  if (!listing) {
    return <p className="text-on-surface-variant text-control">{error ?? "Loading the catalog…"}</p>;
  }

  const retiredApps = listing.problems.filter((p) => p.appId && p.retired);
  const brokenApps = listing.problems.filter((p) => p.appId && !p.retired);
  const catalogProblems = listing.problems.filter((p) => !p.appId);

  return (
    <div>
      <InstallFromUrl onInstalled={() => void refresh()} />
      <p className="text-on-surface-variant text-control mb-5">
        Apps from other repositories, built on this machine from the exact commit the catalog names. An install
        downloads the source and runs its build, which can take minutes.
      </p>
      {error && <p className="text-error text-control mb-3">{error}</p>}
      {listing.apps.length === 0 && (
        <p className="text-on-surface-variant text-control">
          The catalog is empty. Apps are added to it in the OS repository, under <code>marketplace/</code>.
        </p>
      )}
      <div className="grid gap-2">
        {rowsOf(listing.apps).map((row) => {
          const app = row.apps[0];
          const nativeUrl = !!app.source;
          const badge = nativeUrl && app.trust ? trustBadge(app.trust) : null;
          const checksForUpdates = nativeUrl && badge?.label !== "Verified";
          const Icon = marketplaceIcon(row.suite ? "package" : app.icon);
          const installed = app.installed;
          const missing = row.apps.some((a) => a.installed?.missing);
          const working = app.job && app.job.state !== "failed";
          const failed = app.job?.state === "failed";
          const outdated = installed && installed.ref !== app.ref;
          const mismatched = row.apps.find(
            (a) => typeof a.sharedKit === "number" && a.sharedKit !== SHARED_KIT_VERSION,
          );
          const kitMismatch = mismatched?.sharedKit;
          const rebuild =
            !!installed && !missing && !outdated && !!mismatched && rebuildFixesKit(mismatched, SHARED_KIT_VERSION);
          const clashing = (a: MarketplaceApp) => clashes.includes(a.id);
          const canOpen = (a: MarketplaceApp) => !!a.installed && !a.installed.missing && !working && !clashing(a);
          let state: string;
          if (working) state = JOB_LABEL[required(app.job, "the job").state];
          else if (app.job?.state === "failed") state = `${JOB_LABEL.failed}: ${app.job.reason ?? ""}`;
          else if (rebuild)
            state = `Built for shared kit ${kitMismatch}; a rebuild for kit ${SHARED_KIT_VERSION} is available`;
          else if (kitMismatch !== undefined)
            state = `Needs an update: built for shared kit ${kitMismatch}, this desktop has ${SHARED_KIT_VERSION}`;
          else if (!installed) state = "Not installed";
          else if (missing) state = "Its build is missing (restored from a backup?)";
          else if (outdated) state = "An update is available";
          else state = `Installed · ${installed.ref.slice(0, 7)}`;
          if (app.server.state === "crashed") state = `Server stopped: ${app.server.reason}`;
          return (
            <div
              key={row.descriptorId}
              data-descriptor-id={row.descriptorId}
              ref={(el) => {
                if (el) rowRefs.current.set(row.descriptorId, el);
                else rowRefs.current.delete(row.descriptorId);
              }}
              className={cn(
                "rounded-control bg-surface-container-low min-w-0 border px-3 py-2.5 transition-colors",
                highlight === row.descriptorId ? "border-primary ring-primary ring-2" : "border-outline-variant",
              )}
            >
              <div className={cn("flex items-center gap-3", failed && "phone:flex-wrap")}>
                <span className="rounded-control border-outline-variant bg-surface-container-lowest text-on-surface flex h-7 w-7 shrink-0 items-center justify-center border">
                  <Icon size={15} strokeWidth={1.75} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="font-ui text-on-surface text-body block truncate font-medium">
                    {row.name}
                    {nativeUrl && (
                      <span className="text-on-surface-variant text-label ml-2 font-semibold">From a URL</span>
                    )}
                    {badge && <SourceBadge warn={badge.warn}>{badge.label}</SourceBadge>}
                    {row.suite && (
                      <span className="text-on-surface-variant text-label ml-2 font-semibold">
                        {row.apps.length === 1 ? "1 app" : `${row.apps.length} apps`}
                      </span>
                    )}
                    {app.type === "service" && (
                      <span className="text-on-surface-variant text-label ml-2 font-semibold">With server</span>
                    )}
                  </span>
                  <span
                    className={cn("text-on-surface-variant text-label block", failed ? "wrap-anywhere" : "truncate")}
                    title={failed ? undefined : state}
                    aria-live="polite"
                  >
                    {rowNote?.id === app.id ? rowNote.text : state}
                  </span>
                  {nativeUrl && (
                    <span className="text-on-surface-variant text-label block truncate">
                      {sourceLine(required(app.source, "the source"))}
                    </span>
                  )}
                </span>
                <div className={cn("flex shrink-0 gap-1.5", failed && "phone:basis-full phone:flex-wrap phone:pl-10")}>
                  {!row.suite && canOpen(app) && (
                    <Button size="sm" variant="primary" onClick={() => openApp(app.id)}>
                      Open
                    </Button>
                  )}
                  {!working && (!installed || missing || outdated) && (
                    <Button size="sm" variant={installed ? "default" : "primary"} onClick={() => void install(row)}>
                      {!installed ? "Install" : missing ? "Reinstall" : "Update"}
                    </Button>
                  )}
                  {!working && rebuild && (
                    <Button size="sm" onClick={() => void install(row)}>
                      Rebuild
                    </Button>
                  )}
                  {checksForUpdates && installed && !working && (
                    <Button size="sm" onClick={() => void checkForUpdate(app)}>
                      Check for update
                    </Button>
                  )}
                  {(installed || failed) && (
                    <Button size="sm" variant="ghost" onClick={() => void showLog(row.descriptorId)}>
                      Log
                    </Button>
                  )}
                  {installed && failed && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => void forget(`/marketplace/apps/${row.descriptorId}/failure`)}
                    >
                      Dismiss
                    </Button>
                  )}
                  {(installed || failed) && !working && (
                    <Button size="sm" variant="ghost" onClick={() => void (installed ? uninstall(row) : clear(row))}>
                      {installed ? "Uninstall" : "Clear"}
                    </Button>
                  )}
                </div>
              </div>
              {moved === app.id && (
                <p className="text-on-surface text-label mt-2" role="status">
                  This URL now points to a different app. Install it from the field above if you want it.
                </p>
              )}
              {update?.id === app.id && (
                <ConsentCard
                  inspection={update.inspection}
                  onCancel={() => setUpdate(null)}
                  onInstalled={() => {
                    setUpdate(null);
                    note(app.id, "Updated.");
                    void refresh();
                  }}
                />
              )}
              {row.suite ? (
                <ul className="border-outline-variant mt-2 grid border-t pt-1" aria-label={`${row.name}'s apps`}>
                  {row.apps.map((a) => {
                    const AppIcon = marketplaceIcon(a.icon);
                    return (
                      <li key={a.id} className="flex min-h-7 min-w-0 items-center gap-2 py-0.5">
                        <AppIcon size={12} strokeWidth={1.75} className="text-on-surface-variant shrink-0" />
                        <span className="font-ui text-on-surface text-control shrink-0 font-medium">{a.name}</span>
                        <span
                          className="text-on-surface-variant text-label min-w-0 flex-1 truncate"
                          role={clashing(a) ? "status" : undefined}
                        >
                          {clashing(a)
                            ? `A built-in app already has the id ${a.id}, so the built-in opens instead.`
                            : a.description}
                        </span>
                        {canOpen(a) && (
                          <Button size="sm" variant="ghost" aria-label={`Open ${a.name}`} onClick={() => openApp(a.id)}>
                            Open
                          </Button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <>
                  {clashing(app) && (
                    <p className="text-on-surface text-label mt-2" role="status">
                      A built-in app already has the id <code>{app.id}</code>, so the built-in opens instead.
                    </p>
                  )}
                  {app.description && <p className="text-on-surface-variant text-label mt-2">{app.description}</p>}
                </>
              )}
              {log?.id === row.descriptorId && (
                <pre className="rounded-control border-outline-variant bg-surface-container-lowest text-on-surface custom-scrollbar text-label mt-2 max-h-60 overflow-auto border p-2 whitespace-pre-wrap select-text">
                  {log.text}
                </pre>
              )}
            </div>
          );
        })}
        {retiredApps.map((p) => {
          const Icon = marketplaceIcon("package");
          return (
            <div
              key={p.file}
              data-descriptor-id={p.appId}
              className="rounded-control border-outline-variant bg-surface-container-low min-w-0 border px-3 py-2.5"
            >
              <div className="flex items-center gap-3">
                <span className="rounded-control border-outline-variant bg-surface-container-lowest text-on-surface-variant flex h-7 w-7 shrink-0 items-center justify-center border">
                  <Icon size={15} strokeWidth={1.75} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="font-ui text-on-surface text-body block truncate font-medium">
                    {required(p.retired, "the retired app").name}
                    <span className="text-on-surface-variant text-label ml-2 font-semibold">From a URL</span>
                    <SourceBadge warn>No longer supported</SourceBadge>
                  </span>
                  <span className="text-on-surface-variant text-label block truncate">
                    A prebuilt app, which this OS no longer runs. Uninstall it.
                  </span>
                  {p.retired?.source && (
                    <span className="text-on-surface-variant text-label block truncate">
                      {sourceLine(p.retired.source)}
                    </span>
                  )}
                </span>
                <div className="flex shrink-0 gap-1.5">
                  <Button size="sm" variant="ghost" onClick={() => void uninstallRetired(p)}>
                    Uninstall
                  </Button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
      {brokenApps.length > 0 && (
        <div className="mt-4">
          <p className="text-on-surface-variant text-label mb-1 font-semibold">Apps that could not be read</p>
          <ul className="text-label grid gap-1">
            {brokenApps.map((p) => {
              const appId = required(p.appId, "the app id");
              return (
                <li key={appId} className="text-on-surface-variant flex items-center gap-2">
                  <span className="min-w-0 flex-1 wrap-anywhere">
                    <code>{p.file}</code>: {p.problem}
                  </span>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      void (p.neverInstalled ? forget(`/marketplace/apps/${appId}`) : uninstallBroken(appId))
                    }
                  >
                    {p.neverInstalled ? "Clear" : "Uninstall"}
                  </Button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {catalogProblems.length > 0 && (
        <div className="mt-4">
          <p className="text-on-surface-variant text-label mb-1 font-semibold">
            Catalog entries that could not be read
          </p>
          <ul className="text-on-surface-variant text-label list-disc pl-5">
            {catalogProblems.map((p) => (
              <li key={p.file}>
                <code>{p.file}</code>: {p.problem}
              </li>
            ))}
          </ul>
        </div>
      )}
      {confirmDialog}
    </div>
  );
}
