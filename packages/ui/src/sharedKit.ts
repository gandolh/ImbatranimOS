import type { ComponentType } from "react";
import type { CommandSource } from "./commandSource";
import type { SystemHandle } from "./system";

export const SHARED_KIT_VERSION = 1;

export const SHARED_KIT_MODULES = [
  "react",
  "react/jsx-runtime",
  "react-dom",
  "react-dom/client",
  "@imbatranim/ui",
] as const;

export type SharedKitModule = (typeof SHARED_KIT_MODULES)[number];

export type NativeHostContext = {
  appId: string;
  assetBase: string;
  server: { http: string; ws: string } | null;
};

export type KitAppProps = { windowId: string; host: NativeHostContext };

export type WindowlessSystemHandle = SystemHandle & { readonly windowId: null };

export type KitBackgroundProps = { host: NativeHostContext };

export type KitAppModule = {
  App: ComponentType<KitAppProps>;
  Background?: ComponentType<KitBackgroundProps>;
  commandSources?: readonly CommandSource[];
};
