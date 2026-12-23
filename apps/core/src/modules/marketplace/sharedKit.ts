import * as React from "react";
import * as JsxRuntime from "react/jsx-runtime";
import * as ReactDom from "react-dom";
import * as ReactDomClient from "react-dom/client";
import type * as KitNamespace from "@imbatranim/ui";
import {
  BOM,
  decodeFileText,
  encodeFileText,
  savedAsUtf8Notice,
  toOldLetters,
  askNewItem,
  blankFile,
  BottomSheet,
  Button,
  canPasteInto,
  Checkbox,
  ConfirmDialog,
  ContextMenu,
  Dialog,
  desktopSessionId,
  FileConflictDialog,
  FileConflictError,
  FileManagerIcon,
  BrowserIcon,
  CalculatorIcon,
  CalendarIcon,
  ClockIcon,
  CodeEditorIcon,
  DiffIcon,
  ImageViewerIcon,
  MediaPlayerIcon,
  PaintIcon,
  SettingsIcon,
  SnippingToolIcon,
  StickyNotesIcon,
  SystemMonitorIcon,
  Input,
  LogsIcon,
  NotepadIcon,
  PROTOCOL_VERSION,
  PaletteDialog,
  Popover,
  PromptDialog,
  Radio,
  RadioGroup,
  renewDesktopSessionId,
  SHARED_KIT_MODULES,
  SHARED_KIT_VERSION,
  ScrollArea,
  Select,
  Separator,
  Slider,
  SystemProvider,
  TEMPLATES_DIR,
  TerminalIcon,
  Tab,
  Tabs,
  TabsList,
  TabsPanel,
  Toggle,
  ToggleGroup,
  Tooltip,
  TOUCH_ONLY,
  UnsavedChangesDialog,
  UploadTooLargeError,
  uniqueName,
  cn,
  describeFileFailure,
  fileClipboard,
  fileName,
  installMapGetOrInsert,
  isTextEntry,
  nameProblem,
  nameStem,
  newFileRows,
  newMenuItem,
  opensWithAnApp,
  queryClient,
  reportFileFailure,
  reportFileRefusal,
  resetOpenedFilesForTest,
  saveOverRead,
  useConfirm,
  useDocumentedShortcuts,
  useElementSize,
  useTouchOnly,
  useLongPress,
  useFileConflict,
  useFileDialog,
  useHeldFiles,
  useOpenIntent,
  usePrompt,
  useRegisteredHotkeys,
  useSaveHotkey,
  useSystem,
  useSystemAppearance,
  useSystemSound,
  useTopWindowKeydown,
  useUnsavedGuard,
  useVirtualList,
  useWindowVisible,
  type SharedKitModule,
} from "@imbatranim/ui";

const KIT: { [K in keyof typeof KitNamespace]: (typeof KitNamespace)[K] } = {
  askNewItem,
  blankFile,
  BottomSheet,
  Button,
  canPasteInto,
  Checkbox,
  ConfirmDialog,
  ContextMenu,
  Dialog,
  desktopSessionId,
  FileConflictDialog,
  FileConflictError,
  FileManagerIcon,
  BrowserIcon,
  CalculatorIcon,
  CalendarIcon,
  ClockIcon,
  CodeEditorIcon,
  DiffIcon,
  ImageViewerIcon,
  MediaPlayerIcon,
  PaintIcon,
  SettingsIcon,
  SnippingToolIcon,
  StickyNotesIcon,
  SystemMonitorIcon,
  Input,
  LogsIcon,
  NotepadIcon,
  PROTOCOL_VERSION,
  PaletteDialog,
  Popover,
  PromptDialog,
  Radio,
  RadioGroup,
  renewDesktopSessionId,
  SHARED_KIT_MODULES,
  SHARED_KIT_VERSION,
  ScrollArea,
  Select,
  Separator,
  Slider,
  SystemProvider,
  TEMPLATES_DIR,
  TerminalIcon,
  Tab,
  Tabs,
  TabsList,
  TabsPanel,
  Toggle,
  ToggleGroup,
  Tooltip,
  TOUCH_ONLY,
  UnsavedChangesDialog,
  UploadTooLargeError,
  uniqueName,
  cn,
  describeFileFailure,
  fileClipboard,
  BOM,
  decodeFileText,
  encodeFileText,
  savedAsUtf8Notice,
  toOldLetters,
  fileName,
  installMapGetOrInsert,
  isTextEntry,
  nameProblem,
  nameStem,
  newFileRows,
  newMenuItem,
  opensWithAnApp,
  queryClient,
  reportFileFailure,
  reportFileRefusal,
  resetOpenedFilesForTest,
  saveOverRead,
  useConfirm,
  useDocumentedShortcuts,
  useElementSize,
  useTouchOnly,
  useLongPress,
  useFileConflict,
  useFileDialog,
  useHeldFiles,
  useOpenIntent,
  usePrompt,
  useRegisteredHotkeys,
  useSaveHotkey,
  useSystem,
  useSystemAppearance,
  useSystemSound,
  useTopWindowKeydown,
  useUnsavedGuard,
  useVirtualList,
  useWindowVisible,
};

/** One shared module: every export of it, as a readable property. */
export type SharedModule = Readonly<Record<string, unknown>>;

/** `globalThis.__imbatranimShared` (contract A). */
export type SharedKitGlobal = Readonly<{
  version: number;
  modules: Readonly<Record<SharedKitModule, SharedModule>>;
}>;

const GLOBAL = "__imbatranimShared";

function frozenModule(ns: object): SharedModule {
  const cjs = (ns as { default?: unknown }).default;
  const exports = cjs !== null && (typeof cjs === "object" || typeof cjs === "function") ? cjs : {};
  return Object.freeze({ ...exports, ...ns });
}

/** The shared kit as it stands, for reading. Undefined until {@link installSharedKit}. */
export function sharedKit(): SharedKitGlobal | undefined {
  return (globalThis as { [GLOBAL]?: SharedKitGlobal })[GLOBAL];
}

/**
 * Put the desktop's own React, React DOM and UI kit on the global a kit app's
 * build reads its imports from. Called before the first kit app's
 * module is imported; the module reads the global as it evaluates. Once per
 * page: the property is frozen, read-only and cannot be redefined, so an app
 * cannot swap a module out from under the others.
 */
export function installSharedKit(): SharedKitGlobal {
  const existing = sharedKit();
  if (existing) return existing;
  const shared: SharedKitGlobal = Object.freeze({
    version: SHARED_KIT_VERSION,
    modules: Object.freeze({
      react: frozenModule(React),
      "react/jsx-runtime": frozenModule(JsxRuntime),
      "react-dom": frozenModule(ReactDom),
      "react-dom/client": frozenModule(ReactDomClient),
      "@imbatranim/ui": frozenModule(KIT),
    }),
  });
  Object.defineProperty(globalThis, GLOBAL, {
    value: shared,
    writable: false,
    enumerable: false,
    configurable: false,
  });
  return shared;
}
