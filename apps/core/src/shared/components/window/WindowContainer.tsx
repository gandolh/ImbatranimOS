import { Suspense, lazy, memo, useCallback, useEffect, useMemo, useState } from "react";
import { useShallow } from "zustand/shallow";
import { topVisibleWindowId, useWindowStore } from "../../store/windowStore";
import { Window } from "./Window";
import { APP_REGISTRY } from "../../../manifest";
import type { AppConfig } from "../../../contract";
import { SystemProvider } from "@imbatranim/ui";
import { createSystemHandle } from "../../../system/createSystemHandle";
import { AppErrorBoundary } from "./AppErrorBoundary";
import { AppErrorFallback } from "./AppErrorFallback";
import { useAppsKnown, useRegistryVersion } from "../../registry/marketplace";
import { focusIntoNewWindowSoon } from "./focusIntoWindow";
import { isLinuxWindow } from "../../../modules/linux-windows/kind";
import { useLinuxWindowsStore } from "../../../modules/linux-windows/linuxWindowsStore";

const LinuxWindowBody = lazy(() =>
  import("../../../modules/linux-windows/LinuxWindowBody").then((m) => ({ default: m.LinuxWindowBody })),
);

const SEP = "␟";

function useOrderedWindows(): {
  id: string;
  appId: string;
  zIndex: number;
  isVisible: boolean;
  workspaceId: number;
}[] {
  const keys = useWindowStore(
    useShallow((s) =>
      s.windows.map(
        (w) => `${w.id}${SEP}${w.appId}${SEP}${w.zIndex}${SEP}${w.isVisible ? 1 : 0}${SEP}${w.workspaceId}`,
      ),
    ),
  );
  return keys.map((k) => {
    const [id, appId, zIndex, isVisible, workspaceId] = k.split(SEP);
    return {
      id,
      appId,
      zIndex: Number(zIndex),
      isVisible: isVisible === "1",
      workspaceId: Number(workspaceId),
    };
  });
}

export function WindowContainer() {
  const orderedWindows = useOrderedWindows();
  const activeWorkspace = useWindowStore((s) => s.activeWorkspace);
  useRegistryVersion();
  const focusedId = topVisibleWindowId();

  return (
    <div className="isolate">
      {orderedWindows.map((w) => (
        <WindowSlot
          key={w.id}
          windowId={w.id}
          app={APP_REGISTRY.find((a) => a.id === w.appId)}
          appId={w.appId}
          isFocused={w.id === focusedId}
          onActiveWorkspace={w.workspaceId === activeWorkspace}
        />
      ))}
    </div>
  );
}

const WindowSlot = memo(function WindowSlot({
  windowId,
  app,
  appId,
  isFocused,
  onActiveWorkspace,
}: {
  windowId: string;
  app: AppConfig | undefined;
  appId: string;
  isFocused: boolean;
  onActiveWorkspace: boolean;
}) {
  const closeWindow = useWindowStore((s) => s.closeWindow);
  const frameOnly = useLinuxWindowsStore((s) => s.byWindow[windowId]?.decorations === "client");
  const linuxOpen = useLinuxWindowsStore((s) => Object.keys(s.byWindow).length > 0);
  const [remountKey, setRemountKey] = useState(0);

  const reload = useCallback(() => setRemountKey((k) => k + 1), []);
  const close = useCallback(() => closeWindow(windowId), [closeWindow, windowId]);

  const system = useMemo(() => createSystemHandle(appId, windowId), [appId, windowId]);

  const AppComponent = app?.component;
  const minSize = app?.minSize ?? { width: 240, height: 180 };
  const appName = app?.name ?? appId;

  const body = useMemo(
    () => (
      <WindowBody
        windowId={windowId}
        appId={appId}
        appName={appName}
        AppComponent={AppComponent}
        system={system}
        remountKey={remountKey}
        reload={reload}
        close={close}
      />
    ),
    [windowId, appId, appName, AppComponent, system, remountKey, reload, close],
  );

  return (
    <Window
      windowId={windowId}
      minSize={minSize}
      isFocused={isFocused}
      onActiveWorkspace={onActiveWorkspace}
      frameOnly={frameOnly}
      fadeOnly={linuxOpen || isLinuxWindow(appId)}
    >
      {body}
    </Window>
  );
});

function WindowBody({
  windowId,
  appId,
  appName,
  AppComponent,
  system,
  remountKey,
  reload,
  close,
}: {
  windowId: string;
  appId: string;
  appName: string;
  AppComponent: AppConfig["component"] | undefined;
  system: ReturnType<typeof createSystemHandle>;
  remountKey: number;
  reload: () => void;
  close: () => void;
}) {
  return (
    <>
      {isLinuxWindow(appId) ? (
        <AppErrorBoundary
          key={remountKey}
          appId={appId}
          appName={appName}
          fallback={(error) => <AppErrorFallback appName={appName} error={error} onReload={reload} onClose={close} />}
        >
          <Suspense fallback={null}>
            <LinuxWindowBody windowId={windowId} />
          </Suspense>
        </AppErrorBoundary>
      ) : AppComponent ? (
        <AppErrorBoundary
          key={remountKey}
          appId={appId}
          appName={appName}
          fallback={(error) => <AppErrorFallback appName={appName} error={error} onReload={reload} onClose={close} />}
        >
          <SystemProvider system={system}>
            <Suspense fallback={<AppOnItsWay />}>
              <AppComponent windowId={windowId} />
              <FirstFocus windowId={windowId} />
            </Suspense>
          </SystemProvider>
        </AppErrorBoundary>
      ) : (
        <NoApp appId={appId} />
      )}
    </>
  );
}

function AppOnItsWay() {
  return <div className="text-on-surface-variant text-note flex h-full items-center justify-center p-3">Loading…</div>;
}

/** An installed app is in the registry only once the list of them was read, so until then this one may just be late. */
function NoApp({ appId }: { appId: string }) {
  if (!useAppsKnown()) return <AppOnItsWay />;
  return <div className="text-on-surface-variant text-note p-3">Unknown app: {appId}</div>;
}

function FirstFocus({ windowId }: { windowId: string }) {
  useEffect(() => focusIntoNewWindowSoon(windowId), [windowId]);
  return null;
}
