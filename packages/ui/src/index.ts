export { cn } from "./cn";

export { Button } from "./components/Button";
export { BottomSheet } from "./components/BottomSheet";
export { Checkbox } from "./components/Checkbox";
export { Dialog, type DialogChangeDetails } from "./components/Dialog";
export { PaletteDialog } from "./components/PaletteDialog";
export { Popover } from "./components/Popover";
export { Radio, RadioGroup } from "./components/RadioGroup";
export { Slider } from "./components/Slider";
export { Tab, Tabs, TabsList, TabsPanel } from "./components/Tabs";
export { Toggle, ToggleGroup } from "./components/Toggle";
export { Input } from "./components/Input";
export { ScrollArea } from "./components/ScrollArea";
export { Select } from "./components/Select";
export { Separator } from "./components/Separator";
export { Tooltip } from "./components/Tooltip";
export { ConfirmDialog, useConfirm } from "./components/ConfirmDialog";
export { UnsavedChangesDialog } from "./components/UnsavedChangesDialog";
export { FileConflictDialog, type FileConflictDialogProps } from "./components/FileConflictDialog";
export { ContextMenu, type ContextMenuItem } from "./components/ContextMenu";
export { ThemeIcon, forgetThemeIcons } from "./components/ThemeIcon";
export { PromptDialog, usePrompt, type PromptOptions } from "./components/PromptDialog";

export {
  BrowserIcon,
  CalculatorIcon,
  CalendarIcon,
  ClockIcon,
  CodeEditorIcon,
  DiffIcon,
  FileManagerIcon,
  ImageViewerIcon,
  LogsIcon,
  MediaPlayerIcon,
  NotepadIcon,
  PaintIcon,
  SettingsIcon,
  SnippingToolIcon,
  StickyNotesIcon,
  SystemMonitorIcon,
  TerminalIcon,
} from "./appIcons";

export { useVirtualList } from "./hooks/useVirtualList";
export type { VirtualList } from "./hooks/useVirtualList";
export { useLongPress, type LongPressHandlers, type LongPressOptions, type LongPressPoint } from "./hooks/useLongPress";
export { TOUCH_ONLY, useTouchOnly } from "./hooks/useTouchOnly";
export { useElementSize, type ElementSize, type ElementSizeRef } from "./hooks/useElementSize";

export { installMapGetOrInsert } from "./lib/mapGetOrInsert";
export { isTextEntry } from "./lib/textEntry";
export { desktopSessionId, renewDesktopSessionId } from "./lib/desktopSession";
export { fileName, FileConflictError, UploadTooLargeError } from "./lib/files";
export { fileIconNames } from "./lib/fileIconNames";
export { newDraftId, type DraftKeeper } from "./lib/draftKeeper";
export { keepWindowState, lineFrom, placeFrom, readWindowState } from "./lib/windowState";
export { applySelect, modeFromEvent, nextAnchor, rangeBetween, type SelectMode } from "./lib/selectionModel";
export {
  BOM,
  decodeFileText,
  encodeFileText,
  savedAsUtf8Notice,
  toOldLetters,
  type FileEncoding,
} from "./lib/textEncoding";
export { canPasteInto, fileClipboard, useHeldFiles, type HeldFiles } from "./lib/fileClipboard";
export { saveOverRead, type SaveOverReadOutcome } from "./lib/saveOverRead";
export { describeFileFailure, type FileFailureOptions } from "./lib/fileFailureText";
export {
  askNewItem,
  blankFile,
  nameProblem,
  nameStem,
  newFileRows,
  newMenuItem,
  opensWithAnApp,
  uniqueName,
  TEMPLATES_DIR,
  type BlankKind,
  type NewFileRow,
  type NewItemHost,
  type NewItemPlan,
  type TemplateEntry,
} from "./lib/newFileTypes";

export type { LogEntry, LogLevel, LogSource } from "./lib/systemLog";

export { queryClient } from "./queryClient";

export { PROTOCOL_VERSION } from "./system";
export type {
  DataEntry,
  DataFile,
  DataKind,
  DataOptions,
  DataWriteOptions,
  DataRemoveOptions,
  Draft,
  DraftInput,
  DraftLoadOptions,
  DraftOf,
  FileChoice,
  OpenerCandidate,
  OpenerResolution,
  PickDirectoryOptions,
  PickOpenOptions,
  PickSaveOptions,
  ScheduleDomain,
  ShortcutBinding,
  ShortcutDoc,
  ShortcutScope,
  SystemAppearance,
  SystemAppearanceState,
  SystemData,
  SystemDrafts,
  SystemEvent,
  SystemEventMap,
  SystemFs,
  SystemHandle,
  SystemHttp,
  SystemHttpRequestConfig,
  SystemHttpResponse,
  SystemIntents,
  SystemNotifyInput,
  SystemNotifyLevel,
  SystemSchedule,
  SystemServer,
  SystemServerAddress,
  SystemShortcuts,
  SystemSound,
  SystemSoundState,
  SystemWindow,
  SystemProgress,
  SystemProgressState,
  UploadOptions,
  VersionedBytes,
} from "./system";
export { SystemProvider, useSystem } from "./systemContext";

export { SHARED_KIT_MODULES, SHARED_KIT_VERSION } from "./sharedKit";
export type {
  KitAppModule,
  KitAppProps,
  KitBackgroundProps,
  NativeHostContext,
  SharedKitModule,
  WindowlessSystemHandle,
} from "./sharedKit";
export type { CommandItem, CommandSource, CommandSourceContext } from "./commandSource";

export {
  reportFileFailure,
  reportFileRefusal,
  useDocumentedShortcuts,
  useRegisteredHotkeys,
  useSaveHotkey,
  useSystemAppearance,
  useTopWindowKeydown,
  useUnsavedGuard,
  useWindowVisible,
  type TopWindowKeydownOptions,
} from "./hooks/systemHooks";
export { useSystemSound } from "./hooks/systemSound";
export { useDraftKeeper } from "./hooks/useDraftKeeper";
export { useFileConflict, type FileConflict, type FileConflictChoice } from "./hooks/useFileConflict";
export { useFileDialog, useOpenIntent, resetOpenedFilesForTest, type OpenedFile } from "./hooks/openIntent";
