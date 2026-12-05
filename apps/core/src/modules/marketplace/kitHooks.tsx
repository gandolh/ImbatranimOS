import { useMemo, type ComponentType } from "react";
import {
  SystemProvider,
  useSystem,
  type CommandItem,
  type CommandSource,
  type CommandSourceContext,
  type KitAppModule,
  type KitBackgroundProps,
  type NativeHostContext,
  type SystemHandle,
} from "@imbatranim/ui";
import { api } from "../../lib/axios";
import { notify } from "../../shared/store/notificationStore";
import { useAddonStore } from "../../shared/store/addonStore";
import { getEnabledApps } from "../../shared/registry/enabledApps";
import { isCurrentBuild, kitHookApps, setKitService, type MarketplaceApp } from "../../shared/registry/marketplace";
import { registerAppSources, unregisterAppSources } from "../../shared/commands/coreSources";
import { createAppInstance, type AppInstance } from "../../system/appInstance";
import { createSystemData } from "../../lib/appData";
import { apiUrl } from "./apiUrl";
import { importKitModule } from "./kitModule";
import { hookRefusal, isComponent, kitRefusal, protocolRefusal } from "./refusals";
import { scopeHandle, withServer } from "./scopeHandle";

type Loaded = {
  entryPath: string;
  /** The windowless copy its command sources search as, closed when they go. */
  instance: AppInstance | null;
  /** Show its hidden sources again: the app was turned off and on. */
  revive: () => void;
};

const loaded = new Map<string, Loaded>();
const pending = new Map<string, string>();
let enabledBefore = new Set<string>();

/**
 * Bring the hooks in line with the registry: unload those of apps that left
 * or were rebuilt, and load those of enabled apps that declare one and have
 * none loaded yet. Run after every registry sync and every add-on toggle.
 */
export function syncKitHooks(): void {
  const apps = kitHookApps();
  const enabled = new Set(getEnabledApps().map((a) => a.id));
  for (const [id, record] of loaded) {
    if (!isCurrentBuild(id, record.entryPath)) unload(id);
    else if (enabled.has(id) && !enabledBefore.has(id)) record.revive();
  }
  enabledBefore = enabled;
  for (const app of apps) {
    const entryPath = app.installed?.entryPath;
    if (!entryPath || !enabled.has(app.id)) continue;
    if (loaded.has(app.id) || pending.get(app.id) === entryPath) continue;
    if (protocolRefusal(app) ?? kitRefusal(app)) continue;
    pending.set(app.id, entryPath);
    void load(app, entryPath).finally(() => {
      if (pending.get(app.id) === entryPath) pending.delete(app.id);
    });
  }
}

useAddonStore.subscribe((state, previous) => {
  if (state.disabled !== previous.disabled) syncKitHooks();
});

function unload(appId: string): void {
  const record = loaded.get(appId);
  loaded.delete(appId);
  unregisterAppSources(appId);
  record?.instance?.close();
}

async function load(app: MarketplaceApp, entryPath: string): Promise<void> {
  const href = apiUrl(entryPath).href;
  let mod: unknown;
  try {
    mod = await importKitModule(href);
  } catch (err) {
    if (!isCurrentBuild(app.id, entryPath)) return;
    loaded.set(app.id, { entryPath, instance: null, revive: () => undefined });
    report(app, `${app.name}'s ${hooksOf(app)} cannot run.`, `Its module did not load: ${text(err)}`);
    return;
  }
  if (!isCurrentBuild(app.id, entryPath)) return;
  const exports = (typeof mod === "object" && mod !== null ? mod : {}) as Partial<KitAppModule>;
  const record: Loaded = { entryPath, instance: null, revive: () => undefined };
  loaded.set(app.id, record);
  const host: NativeHostContext = {
    appId: app.id,
    assetBase: new URL(".", href).href,
    server: null,
  };

  if (app.background) {
    const Background = exports.Background;
    if (isComponent<KitBackgroundProps>(Background)) {
      setKitService(app, kitService(app, Background, host));
    } else {
      report(app, `${app.name}'s background service cannot run.`, hookRefusal(app, "Background"));
    }
  }

  if (app.commandSources) {
    const sources = exports.commandSources;
    if (!isSourceList(sources)) {
      report(app, `${app.name}'s commands cannot run.`, hookRefusal(app, "commandSources"));
      return;
    }
    const instance = createAppInstance(app.id, null);
    record.instance = instance;
    const ctx = sourceContext(app, instance);
    const wrapped = sources.map((source) => kitSource(app, source, ctx));
    record.revive = () => wrapped.forEach((w) => w.revive());
    const refused = registerAppSources(
      app.id,
      wrapped.map((w) => w.source),
    );
    if (refused.length > 0) {
      report(
        app,
        `${app.name}'s commands were left out.`,
        `Another source already lists results under ${refused.map((g) => `"${g}"`).join(", ")}.`,
      );
    }
  }
}

function hooksOf(app: MarketplaceApp): string {
  if (app.background && app.commandSources) return "background service and commands";
  return app.background ? "background service" : "commands";
}

function kitService(
  app: MarketplaceApp,
  Background: ComponentType<KitBackgroundProps>,
  host: NativeHostContext,
): ComponentType {
  function KitService() {
    const system = useSystem();
    const scoped = useMemo(
      () =>
        scopeHandle(
          withServer(system, {
            request: () =>
              Promise.reject(new Error(`${app.name}'s background service cannot start its server; only a window can.`)),
          }),
          app.capabilities,
          app.name,
        ),
      [system],
    );
    return (
      <SystemProvider system={scoped}>
        <Background host={host} />
      </SystemProvider>
    );
  }
  KitService.displayName = `KitService(${app.id})`;
  return KitService;
}

function sourceContext(app: MarketplaceApp, instance: AppInstance): CommandSourceContext {
  const fenced = scopeHandle({ http: instance.http } as unknown as SystemHandle, app.capabilities, app.name);
  const data = createSystemData(instance.http);
  return {
    get http() {
      return fenced.http;
    },
    data,
  };
}

function kitSource(
  app: MarketplaceApp,
  source: CommandSource,
  ctx: CommandSourceContext,
): { source: CommandSource; revive: () => void } {
  const prefix = `${app.id}:`;
  let hidden = false;
  const crash = (err: unknown) => {
    if (hidden) return;
    hidden = true;
    report(app, `${app.name}'s commands stopped working.`, text(err), "Command source");
  };
  const wrapped: CommandSource = {
    group: source.group,
    search(query) {
      if (hidden) return Promise.resolve([]);
      let answer: Promise<unknown>;
      try {
        answer = Promise.resolve(source.search(query, ctx));
      } catch (err) {
        crash(err);
        return Promise.resolve([]);
      }
      return answer.then(
        (items) => {
          if (hidden) return [];
          if (!Array.isArray(items)) {
            crash(new Error(`${source.group}: search answered with something other than a list`));
            return [];
          }
          return items.filter(isItem).map((item) => ({
            id: prefix + item.id,
            label: item.label,
            ...(typeof item.subtitle === "string" ? { subtitle: item.subtitle } : {}),
            group: source.group,
          }));
        },
        (err: unknown) => {
          crash(err);
          return [];
        },
      );
    },
    activate(item) {
      if (hidden) return;
      const id = item.id.startsWith(prefix) ? item.id.slice(prefix.length) : item.id;
      try {
        source.activate({ ...item, id });
      } catch (err) {
        crash(err);
      }
    },
  };
  return {
    source: wrapped,
    revive: () => {
      hidden = false;
    },
  };
}

function isSourceList(value: unknown): value is CommandSource[] {
  return (
    Array.isArray(value) &&
    value.every(
      (s: unknown) =>
        typeof s === "object" &&
        s !== null &&
        typeof (s as CommandSource).group === "string" &&
        (s as CommandSource).group.trim() !== "" &&
        typeof (s as CommandSource).search === "function" &&
        typeof (s as CommandSource).activate === "function",
    )
  );
}

function isItem(value: unknown): value is CommandItem {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as CommandItem).id === "string" &&
    typeof (value as CommandItem).label === "string"
  );
}

function text(err: unknown): string {
  return err instanceof Error && err.message ? err.message : String(err);
}

function report(app: MarketplaceApp, title: string, body: string, kind = "Hook"): void {
  notify({ title, body, level: "error", appId: app.id });
  void api
    .post("/logs/client-error", { appId: app.id, message: `${kind}: ${body}`.slice(0, 300) })
    .catch(() => undefined);
  // eslint-disable-next-line no-console -- no client logger yet (2026-11-11)
  console.error(`[${app.id}] ${title}`, body);
}
