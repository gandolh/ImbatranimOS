---
summary: The house UI style as enforceable rules, derived from the code 2026-07-31 (refreshed 2026-12-09: on a touch-only screen the kit's Button, Toggle and tabs are 44 px, a coarse pointer raises the 8-10 px steps to 12, a tap opens no tooltip; a touch-only screen takes the phone's touch sizes through the `touch:` variant; refreshed 2026-12-08: notification and toast controls 44 px on touch, a popover's body is never lazy, nothing widens the page; refreshed 2026-11-22: a window's own poll pauses while it is hidden; refreshed 2026-11-19 for brief 91: the ghost Button, a bare Input and ScrollArea ring on focus, motion is motion-safe only, kit menu rows are 44 px under 600 px; refreshed 2026-11-13 for brief 88's redesign: the type scale with line heights and a coarse-pointer step, nothing under 11 px in the shell, sentence-case labels, the display face, the desk token, the phone rule under 600 px, floating bodies on surface-container-low; refreshed 2026-11-03 for the two themes and their modes: the strong and soft accent, the five token radii, the shadow variables, the per-theme UI font, a check in Apricot light and Classic dark; refreshed 2026-10-21 for the shared kit (2026-10-21): a marketplace kit app follows every rule as an add-on does, and the tokens now live in packages/ui/src/theme.css; refreshed 2026-08-23 for the brief-48 seam: §1's import rule is now @imbatranim/ui + the injected `system` handle, `@imbatranim/core` is type-only; and 2026-08-07 for the async close guards themed confirm work (2026-08-07) (rule 43: no native dialogs — the themed UnsavedChangesDialog + async close guards; rule 27: the promoted kit ContextMenu) and 2026-08-05 for the work of 2026-08-05: sticky-notes citations, the desktop-layer contract, the Select-label fix, the secondary token aliases) — import rule and core export surface, the real token/accent names, type + density scale, in-window layout (incl. the unclamped-defaultSize trap), the one canonical answer for confirm/prompt/toast/empty/loading/context-menu/hotkey/save-spine, icon sizing, the accessibility floor, the anti-patterns to copy around, and a 14-item pre-flight checklist.
updated: 2026-12-30
---

# ImbatranimOS UI conventions — the house style, as rules

Derived by reading the code, 2026-07-31. Identity is **locked**: Win7-classic layout, drawn in one of two **themes** (2026-11-02, [decisions-themes.md](decisions-themes.md)): Apricot, the default (cream, pastel accents, soft token radii, Figtree), and Classic (B&W + crimson, square, Space Grotesk), each in a light and a dark **mode**, light by default. Implement inside it, in tokens, so one component works in all four combinations. **A marketplace kit app follows every rule here exactly as an add-on does** (2026-10-21): it renders in the desktop's tree with the shared kit; only its imports are read from `globalThis.__imbatranimShared` and its utilities come from its own stylesheet, compiled against `packages/ui/src/theme.css` ([marketplace/README.md](../../marketplace/README.md#kit-apps)).

**Copy `apps/add-ons/clock`** — the best-behaved app: pure SDK kit, correct tokens, honest `minSize`, `notify()` for async events. `file-manager` is the richest but violates §8. `sticky-notes` **was** the inherited counter-example; the sticky-notes work (2026-08-05) (2026-08-05) rewrote it to the rules below, so it is now safe to read — and it is the only worked example of a **desktop layer** ([§47](ui-desktop-layer.md)).

## 1. The import rule

1. Import **only** `@imbatranim/ui`, `lucide-react`, `react`, `@tanstack/react-query`, and your own declared deps. Since **the system-handle seam (2026-08-06)** the split is absolute
   (the `imbatranimos/add-on-boundary` block of the root `eslint.config.mjs`; each add-on had its own config before 2026-11-11): `@imbatranim/core` is **type-only** — a value import from it is an eslint error, since values are what would couple an app
   bundle to the OS; in practice you import it once, for `AddonManifest`/`AppConfig`. Deep paths, sibling add-ons and `../../core/*` escapes are blocked too.
2. Never re-implement anything on the SDK surface — **read `packages/ui/src/index.ts`**, don't trust a copy of the list: `cn`; the kit (`Button`, `Checkbox`, `Dialog`, `Input`,
   `ScrollArea`, `Select`, `Separator`, `Tooltip`, `ContextMenu`, `ConfirmDialog`/`useConfirm`, `PromptDialog`/`usePrompt`, `UnsavedChangesDialog`, `FileConflictDialog`/`useFileConflict`); pure hooks
   (`useVirtualList`, `useElementSize`); the shared `queryClient`; the save/open spine (`useSaveHotkey`, `useUnsavedGuard`, `useOpenIntent`, `useFileDialog`,
   `useTopWindowKeydown`, `useDocumentedShortcuts`, `useRegisteredHotkeys`, `useWindowVisible`, `useSystemAppearance`); file helpers (`fileName`, `UploadTooLargeError`, `FileConflictError`,
   `describeFileFailure`, `reportFileFailure`). **Anything that touches the OS comes off the injected handle instead**, never an import: `const system = useSystem()`, then
   `system.fs` / `.http` / `.window` / `.intents` / `.shortcuts` / `.appearance` / `.schedule` / `.notify()` / `.on()`. `packages/ui/src/system.ts` **is** the protocol spec —
   read it before inventing a call; [glossary.md](glossary.md) has capability vs library.
3. One import statement per specifier: `import { Button, Input, cn } from '@imbatranim/ui'` (`calculator/src/BasicPad.tsx:2` right; `file-manager/src/FileManager.tsx:12-19`
   wrong — nine statements, same specifier).
4. **Missing from the kit** — propose adding it to `@imbatranim/ui`, don't grow a private copy. (**Shipped since**: `ContextMenu`, the context-menu kit (2026-08-07) → §27; the file-open picker as the
   `system.fs.pick*` portal capability + `useFileDialog`, the system-handle seam (2026-08-06); `useTopWindowKeydown`, now an SDK hook.) Still missing: **Tabs** (hand-rolled 2×: `Calculator.tsx:31-52`,
   `clock/src/Clock.tsx:67-81`); an **EmptyState**; a `Tooltip` that can render as a non-button (§8).

## 2. Tokens and colour

5. Only semantic token classes. Real names, the `@theme static` block in `packages/ui/src/theme.css` (in `apps/core/src/index.css` until the shared kit (2026-10-21)) — surfaces `surface`, `surface-dim`, `surface-bright`,
   `surface-container-lowest`/`-low`/`surface-container`/`-high`/`-highest`; text `on-surface` (primary), `on-surface-variant` (muted), `inverse-surface`/`inverse-on-surface`
   (tooltips); borders `outline-variant` (default hairline) and `outline` (stronger); accent `primary` + `on-primary`, `primary-container` + `on-primary-container`; `error`,
   `on-error`, `error-container`, `on-error-container`; and `secondary` / `on-secondary` / `secondary-container` / `on-secondary-container`, which are **aliases** of
   on-surface-variant / surface / surface-container-high / on-surface (`theme.css`) — real classes, but prefer the surface names, because `text-secondary` reads like a
   second accent and there isn't one. As utilities: `bg-surface-container-low`, `text-on-surface-variant`, `border-outline-variant`, `bg-primary text-on-primary`. Since 2026-11-13 also `desk` (`--k-desk`: the ground under an app's page, `surface-container` in light, `-lowest` in dark), `on-error` per mode, and imbatranim-apps' `--container-*`/`--spacing-*` widths and bar heights.
6. **The accent is a runtime CSS var, never a literal.** `applyAppearance()` (`appearanceStore.ts`) stamps it on `<html>`, and `theme.css` maps `primary` to it. So
   `bg-primary` tracks the user's accent choice; a hex does not. Each theme has its own presets (`ACCENT_PRESETS`): Classic's four (crimson default), Apricot's five
   pastels (Apricot default), and the accent is saved per theme.

   **Strong and soft** (2026-11-03). Each accent has two pairs, both stamped by `applyAppearance()`: strong `primary` / `on-primary` (`--accent`) and soft
   `primary-container` / `on-primary-container` (`--accent-soft`). In Classic the two are the same colour. In Apricot light, strong is a deep shade with white on it and
   soft is the pastel with dark text, which fails as text or a border on cream; in Apricot dark (2026-11-13) soft is a deep container with pastel text and strong is the pastel. So:
   - **A selected, current or chosen state is soft**: `bg-primary-container text-on-primary-container`. Examples: the selected file row (`FileList.tsx`), the
     highlighted Start menu or context-menu item, the chosen option of a segmented control, a toggle or tab that is on (`<Button variant="selected">`).
   - **An action or an indicator is strong**: a primary action (`<Button variant="primary">` for Install, Save, OK), a progress fill (`bg-primary`,
     `StorageSettings.tsx`), an unread badge, a thin indicator such as the taskbar's current-task line, and the calendar's today marker.
   - **Text, focus rings and borders stay `primary`**, including the border around a selected chip: the pastel fill alone sits under 3:1 against cream, the
     border keeps the state visible.
7. **Themes and modes are the same token names with other values**: four blocks in `index.css`, keyed on `[data-os-theme]` and `[data-theme]` (which keeps its name
   and means the mode). Tokens alone buy you all four. Never add a `dark:` variant or branch on the theme in component code; theme-only chrome uses `apricot:`.
   Settings offers Light, Dark and System (brief 87, 2026-11-12): the store keeps a `modePreference` and the mode it paints; System follows `prefers-color-scheme`, and `data-theme` is only ever `light` or `dark`. A first visit is light.
8. Forbidden: hex, Tailwind palette colours (`bg-red-500`, `text-slate-400`), gradients, and numeric `rounded-*`. **Corners are the six token radii** (2026-11-03):
   `rounded-window` (frames, dialogs), `rounded-menu` (Start, context menus, popups, toasts), `rounded-control` (buttons, inputs, tooltips), `rounded-item` (list
   rows, menu items, in a list padded by `px-(--k-list-inset)`), `rounded-tile` (desktop icons, widgets), `rounded-small` (checkboxes, swatches, key caps) — soft in Apricot, `0px` in Classic, where `index.css` also forces `border-radius: 0 !important`. In Apricot,
   bordered boxes and cards inside windows take `rounded-control` too; edge-to-edge panels stay square. A maximised or snapped window drops `rounded-window`. Theme-only styling uses the `apricot:` variant.
9. **Shadows only on floating layers**, and only the shadow variables (`index.css`), as `shadow-(--k-shadow-…)`: `window` / `window-focused` (frames), `menu` (Start),
   `popup` (context menus, Select), `dialog` (dialogs, Alt+Tab), `tile` (desktop icons, Apricot only). Classic keeps the old recipes as their values; Apricot's
   are warm-tinted. Also `toast`, `tooltip`, `tray` and `card` (the sign-in card), 2026-11-03; the kit's `Popover` and `BottomSheet` take `menu` (2026-11-13). Every floating layer's body (Start, windows, Settings, the kit's dialogs and menus) is `surface-container-low`. In-window content is flat (no shadow) —
   separation is a 1px `border-outline-variant` plus a surface-container step, with the corners of rule 8.
10. Never invent a colour to mean a state. Levels are told apart by **icon shape**; only `error` gets colour (`notifications/levelStyle.ts:11-18`). Success is `text-primary`,
    not green. An **error shows by shape too** (2026-11-19): an invalid kit field draws a circle-alert mark at its inline end, `aria-hidden`, besides the red border, since an accent near the error red (Crimson in Classic dark) makes the focus ring and the error border look alike. The kit `Input` does it for both signals, `aria-invalid` and a Base UI Field's `data-invalid` (the mark is always rendered and shown by `peer` variants; border and end padding follow the same two); a new invalid-capable field copies it.

## 3. Typography and spacing

11. `font-ui` follows the theme — Figtree in Apricot, Space Grotesk in Classic (`--k-font-ui`) — for chrome, labels, numbers; never name either family. `font-display` (Solway 700 in Apricot, Space Grotesk in Classic) is for the wordmark, Start's letter heads and page titles only. `font-content`
    = Inter (user-authored prose) in both; `font-mono` for code panes and for numbers that run (`clock/src/tabs/Stopwatch.tsx:21`). A canvas reads `--font-ui` from `<html>` at draw time.
12. The root keeps the browser's size and **`body` is 13px** (`index.css`); `--spacing` in the kit's `theme.css` is `0.203125rem` (13/16 of Tailwind's step), so every spacing utility keeps its pixels (`p-2` is 6.5px). The type scale is **named** in `@theme` (brief 87, 2026-11-12), and `text-[Npx]` is gone:
    `text-label` 11/15 labels/meta/status bars/tabs · `text-control` 12/16 buttons/list rows/menu items · `text-body` 13/18 body, inputs · `text-lead` 15/18 section heads, the wordmark · `text-index` 16/20 Start's letter heads · `text-headline` 24/30 page titles (2026-11-13). A coarse pointer raises label, control and body to 12/16, 14/20, 14/20, and `text-nano`, `-micro` and `-tiny` to 12 (`index.css`, 2026-12-09), so no text on a touch screen is under 12 px; and a phone's field takes `pointer-coarse:text-index` so it does not zoom. **Nothing in the shell or the add-ons is under 11 px** (12 on a coarse pointer; the add-ons since 2026-12-10); `text-nano`/`-micro`/`-tiny` stay defined only for marketplace kit apps. The phone layout is a viewport under 600 px: the `phone:` variant in classes (`index.css`, one step more specific, so a kit app's stylesheet cannot undo it; `apricot:` is raised the same way since 2026-11-19, `:root` in front of its `:where()`, so a kit utility for the same property loads later and still loses; a shell utility meant to override an `apricot:` one must be a variant of equal rank, such as `phone:`), `isPhoneWidth()` (`lib/phone.ts`) in code. `phone:` exists only in the desktop's `index.css`, so kit code (`packages/ui`) says `max-[600px]:`, which a kit app's stylesheet also knows, on a property no other utility on the element sets (2026-11-19).
    Larger type only for a real display value: `text-headline` calculator readout (`calculator/src/BasicPad.tsx`), `text-display-lg` timer (`clock/src/tabs/Timer.tsx`), both with `tabular-nums`. A new size is a `--text-*` name in `theme.css` and in `cn()`'s list (`packages/ui/src/cn.ts`).
    Sizes that read `rem` (`max-w-sm`, `min-w-[8rem]`) are written in pixels, since the root is no longer 13px.
13. Weights: `font-medium` for controls, `font-semibold` for titles/labels, `font-bold` only with `font-display` (the wordmark, letter heads, page titles). Never `font-light`.
14. The house field and group label is sentence case, untracked: `font-ui text-on-surface-variant text-label font-semibold` (`ui/Input.tsx`, `ui/Select.tsx`, Settings' `Group`; 2026-11-13, was tracked capitals). Fields are edged in `outline` (3:1).
15. **Compact density.** Toolbar `px-2 py-1` + `gap-1` (`FileManager.tsx:325`); status bar `px-2 py-0.5` (:524); list row `px-2 py-1` (`FileList.tsx:163`); menu item `px-3 py-1` (`ContextMenu.tsx`), at least 44 px tall under 600 px (`max-[600px]:min-h-target`, owner 2026-11-19; a desktop keeps the 22.5 px row); a kit menu popup is capped at `--available-height` and scrolls inside (a scroll inside it does not close it), and a row takes `closeOnClick={false}` to keep the menu open; the taskbar's workspace buttons are `phone:h-target phone:min-w-target`; **on a touch-only screen of any width** (brief 141, `touch:` in core's `index.css`, `(hover: none) and (pointer: coarse)`, declared before `phone:` so the phone's sizes win) the taskbar is 56 px (`taskbarHeight()`), its buttons 48 px high, the pips 44 px, the title band 48 px with 44 px buttons, Start's search and foot buttons 48 px, and a kit menu row has the same 44 px floor (`[@media(hover:none)_and_(pointer:coarse)]:min-h-target`); **the kit's controls on a touch-only screen** (2026-12-09): `Button`, `Toggle` and `Tab` are at least 44 px tall; an icon-only `Button` (one element child) and a `Toggle` that draws itself are 44 px wide too, the icon centred, so an app's `h-5 w-5` still grows; an icon key that sets its own `min-w-*` (Terminal's equal-width extra keys) and a `Toggle` drawn as a kit `Button` keep the Button's width rule; a hand-rolled `<button>` takes `[@media(hover:none)_and_(pointer:coarse)]:min-h-target` itself (Calculator's memory row); a toolbar that then runs out of width wraps; dialog body `p-3` (`ui/Dialog.tsx:48`); icon-only button `className="h-5 w-5 p-0"` (`FileManager.tsx:398`). Gaps are `gap-0.5/1/2/3`;
    `mb-3`/`mb-4` inside dialogs. `p-6`+ belongs to Settings-style full pages (`Settings.tsx:83`), not to an app toolbar. Exception (2026-11-13, the apps board): imbatranim-apps' toolbar controls are 32 px on a desktop and 44 px on a phone (`h-appbar`, `min-h-target`).

## 4. Layout inside a window

16. Core hands you a flex column whose body is `min-h-0 flex-1` (`window/Window.tsx:316`), so your root is always `<div className="bg-surface-container-lowest flex h-full flex-col">` (`FileManager.tsx:323`, `clock/src/Clock.tsx:62`, `calculator/src/Calculator.tsx:29`). `h-full` — never `h-screen`, never `100vh`
    (`snipping-tool/src/components/AnnotationStage.tsx:415` uses `calc(100vh - 140px)`: wrong, the window is not the viewport).
17. Chrome order is toolbar → optional breadcrumb/tabs → body → status bar. Toolbar: `border-outline-variant bg-surface-container-low flex items-center gap-1 border-b px-2 py-1`. Status bar: the same with `border-t px-2 py-0.5` and `text-[11px]`. Both `shrink-0`/`flex-none`; only the body flexes.
18. Every intermediate flex wrapper needs `min-h-0` (plus `min-w-0` horizontally) or the body pushes past the window and clips controls (`FileManager.tsx:445`,
    `code-editor/src/DiffTool.tsx:303`).
19. **Scroll containment**: `ScrollArea` goes inside the flexed body, never around the whole app — `<ScrollArea className="h-full w-full" viewportRef={ref}>`
    (`FileManager.tsx:460`). Virtualizing? pass `viewportRef` and feed it to `useVirtualList({ getScrollElement: () => viewportRef.current })` (`FileManager.tsx:292,306-311`);
    never query base-ui's internal DOM. Prefer `ScrollArea` to raw `overflow-y-auto` — 17 add-on files still use the raw version and get the browser scrollbar instead of the
    themed one. A vertical `ScrollArea` (the default) gives its content `min-w-0!` (2026-11-19) so a row's `truncate` applies; `horizontal` and `both` keep Base UI's `fit-content`. A strip that scrolls sideways keeps its current item whole in view and fades each cut end with the house `mask-image` fade (the taskbar's task strip, 2026-12-10, `taskStrip.ts`). A `truncate` line takes `leading-tight`, not `leading-none`: the ellipsis clips the line box, and at a leading of 1 a "y" loses 1.5 px (the command palette, 2026-12-10). A row of cells that outgrows the screen wraps into rows rather than scrolling sideways: a grid of `repeat(auto-fit, <cell>)` columns in a `w-max` box with a `max-w`, which Chrome shrinks to its columns (Alt+Tab, 2026-12-10).
20. **Content must survive a short window.** `apps/core/src/shared/store/windowStore.ts:211` sets `size` from `defaultSize` **verbatim, with no viewport clamp**, and the
    taskbar eats 44px (`windowStore.ts:27`, `taskbar/Taskbar.tsx:11`). Therefore: (a) `defaultSize.height` must fit a 720px-tall viewport with room to spare — ≤620 is safe,
    `code-editor` 680 and `norpdf` 720 are already too tall; (b) `minSize` must be **honest** — the measured smallest height at which every control is still reachable, not a
    round number, and you must test at exactly `minSize`; (c) never put a control in a `flex-none` block _below_ an unbounded `flex-1` block, because the primary action must
    survive first — Calculator's keypad is `flex-none` under a `flex-1` display (`BasicPad.tsx:103,115`), which is why `0 . =` vanishes; (d) never rely on window-level
    scrolling to reach a button. Where a window opens (2026-11-13, `openingPlace`): on a phone, and since 2026-12-11 on any touch-only screen, every window opens maximized above the taskbar (44 px, 56 on a phone: `taskbarHeight()`), and below 1280 px an app whose `AppConfig.fillsDesktop` is set (the catalog's kit apps) fills the desktop less 8 px. Snapped windows share their edge (2026-12-27, `snapSplit.ts`): each workspace has one vertical line and a horizontal one per side, every snapped window is laid out from them, and a drag of an inner edge moves the line, never one window's size.

## 5. Interaction patterns — the one canonical answer each

21. **Confirm** → `useConfirm()`: `const { confirm, confirmDialog } = useConfirm()`, `await confirm({ title, message, destructive: true })`, render `{confirmDialog}`
    (`ui/ConfirmDialog.tsx:68-114`; use at `sticky-notes/src/StickyNotes.tsx:197,200-207`). Never a bespoke `<Dialog>` + two buttons; never `window.confirm`.
22. **Text prompt** → `usePrompt()` — resolves the trimmed string or `null`, Enter confirms, empty disables confirm (`ui/PromptDialog.tsx:202-250`; use at
    `notepad/src/components/FileBrowser.tsx:24,147`).
23. **Toast / error / async completion** → `notify({ title, body?, appId, level })`, level `info|success|warning|error`
    (`apps/core/src/shared/store/notificationStore.ts:122`). Errors are sticky, others auto-dismiss at 6s (`ToastHost.tsx:10,16`). Always pass `appId` so the item gets your
    icon and click-to-open (`clock/src/useClockNotifications.ts`). A `console.error` is never a user-facing signal. The clean shape for a mutation-heavy app is one private
    `reportFailure()` wired into every `onError` (`sticky-notes/src/queries/stickyNotesQueries.ts:20-27`, `todo/src/queries/todosQueries.ts`). An inline banner is acceptable
    only for errors bound to the visible view (`FileManager.tsx:430-442`); a toast is the default. As of the sticky-notes work (2026-08-05) no add-on ships a console-only failure path — the two
    remaining `console.error` calls (`pdf-viewer/src/PdfViewer.tsx:81`, `code-editor/src/CodeEditor.tsx:322`) each sit beside a visible banner, which this rule allows.
24. **Destructive action** → `variant="destructive"` (`ui/Button.tsx:24-27`) **and** `destructive: true` on the confirm. Both, always.
25. **Empty state** → centred column, one big thin glyph, one 12px line — `<div className="text-on-surface-variant flex flex-col items-center justify-center gap-2 py-12"><Folder size={32} strokeWidth={1} /><span className="font-ui text-[12px]">Empty folder</span></div>` (`file-manager/src/components/FileList.tsx:105-112`; 40/1
    variant at `docs/src/Docs.tsx:146`). Say what is empty; do not apologise.
26. **Loading** → centred `text-on-surface-variant font-ui text-[12px]` "Loading…", plus `<Loader2 size={16} className="motion-safe:animate-spin" />` when the wait can exceed ~1s
    (`settings/AboutMachine.tsx:83`; text-only at `FileManager.tsx:462`). An in-place refresh spins the existing icon instead: `<RefreshCw className={cn(isFetching && 'motion-safe:animate-spin')} />` (`FileManager.tsx:411`). No skeleton shimmers.
27. **Context menu** → **never hand-roll one** (the context-menu kit (2026-08-07) promoted the third copy). `onContextMenu={e => { e.preventDefault(); setMenu({x: e.clientX, y: e.clientY}) }}` —
    raw VIEWPORT coords — then `{menu && <ContextMenu x={menu.x} y={menu.y} items={items} onClose={…} label="…"/>}` from `@imbatranim/ui`. Items are data:
    `{label, icon?, onSelect, danger?, disabled?, checked?}`, `{type:'separator'}`, `{type:'custom', key, children}` for a one-off row (`file-manager/src/lib/buildMenuItems.tsx`
    is the worked example). Positioning, edge-flipping, portalling above the taskbar, outside-press/Escape/scroll dismissal and the whole `role="menu"` keyboard contract come
    from the kit — do not re-implement any of them, and do not pass container-relative coordinates. Right-click must also select the row it opened on (`FileList.tsx:150-155`).
    Button-anchored menu bars (`code-editor`'s `MenuButton`) are a different idiom with its own promote counter.
28. **Keyboard shortcut** → scope it to the top-most window or two instances fight over keystrokes. Ctrl/⌘+S is `useSaveHotkey(onSave)`,
    other keys are `useTopWindowKeydown(handler, { ignoreTextEntry })` (both in `packages/ui/src/hooks/systemHooks.tsx`); each looks at whether its own window has the focus. Never bind a bare `window`
    keydown.
29. **Dirty / unsaved** → `const unsavedDialog = useUnsavedGuard(isDirty, title, onSave?)` (the same file) sets the window + taskbar title to `title`, with ` •` after it while dirty, and asks before a close, a reload or Log off. **It gives back the dialog that asks, and the app has to render it** (`{unsavedDialog}`, `notepad/src/components/NoteEditor.tsx`); without `onSave` the dialog has no Save button. The taskbar button has two more states (2026-11-22, both optional on the handle, so check the member exists): **progress**, `system.window.setProgress({ state, value })`, a 3 px bar inside the button above the current-task underline (`bg-primary`, `bg-error`, `bg-on-surface-variant` for paused, a sweeping segment for indeterminate that is a still striped bar under reduced motion), and **attention**, `system.window.requestAttention()`, which fills the button with `primary-container` and pulses it twice (motion-safe) until the window is focused; a focused window's request is ignored.
    Mirror it in your toolbar or status bar as `{name}{dirty ? " •" : ""}` at `text-label text-on-surface-variant` (`code-editor/src/CodeEditor.tsx`, `paint/src/Paint.tsx`).
30. **File/save spine**, in this order (`code-editor/src/CodeEditor.tsx`): `const source = useOpenIntent()`, the file this window was opened with → `fileName(source.path, "untitled")` → `await system.fs.readWithVersion(source.root, source.path)` → `await system.fs.upload(source.root, source.path, bytes, name, { expected })` (catch
    `UploadTooLargeError`) → `useSaveHotkey` + `useUnsavedGuard` (28, 29). `system.fs.downloadUrl()` is for what the browser fetches itself: a download link, or the source of a picture, a film or a song. An app reads bytes through `system.fs`. Cross-app handoff →
    `system.intents.openApp(appId, { openPath, root })` (`FileManager.tsx`). **A save over the file you opened sends the version you read** (2026-10-03): `system.fs.readWithVersion`, keep the token with your saved baseline (not the latest refetch), `upload(..., { expected })`; on `FileConflictError` ask with `useFileConflict()` (Overwrite = upload without `expected`, Reload from disk, Cancel). Save As elsewhere sends none.
31. **Form** → `Input` with the `label` prop (renders the house label and wires `htmlFor` to your `id`; `ui/Input.tsx:9-19`); `Select` with `options={[{value,label}]} value onValueChange placeholder` (`clock/src/tabs/ClockTab.tsx:23-29`); `Checkbox` with `label`. **`Select` now shows the option's `label` on its trigger** — until the bookmarks model (2026-08-05) it
    rendered the raw `value`, because base-ui can only look a label up when `Select.Root` is given an `items` map, so every Select whose value differed from its label (an id,
    a minute offset, a timezone) displayed the value. Fixed once in `ui/Select.tsx` for all callers; the lookup is by `String(value)`, so a numeric `value` still resolves.
    Actions right-aligned in `<div className="flex justify-end gap-2">`, Cancel
    `variant="default"` first, then primary/destructive, disabled while invalid or pending (`FileManager.tsx:553-565`).
32. **A poll that feeds only its own window pauses while the window is hidden** (2026-11-22): minimized or on another workspace it stays mounted under `display: none`, where timers and `refetchInterval` keep running. Gate it on `useWindowVisible()` and read once at once when it shows (`refetchInterval: (q) => visible && … ? ms : false` plus `useRefetchOnShow`, `settings/refetchOnShow.ts`; Logs' follow). Not window work, so they keep running: the look at a running install, which feeds Start and belongs to the tab (`shared/registry/followInstalls.ts`, 2026-12-30), Clock alarms, Calendar reminders, the tray clock, the marketplace server lease, the Snipping Tool's countdown.

## 6. Icons

32. `lucide-react` only — no hand-written SVG (`ui/Checkbox.tsx:25-27` is the one sanctioned existing exception), no icon fonts, no emoji as UI.
33. Size by context: **11–12** in buttons/rows/tabs (`FileManager.tsx:348`, `FileList.tsx:197`, `Clock.tsx:36`) · **13** window controls (`window/Window.tsx:297`) · **14–16**
    menus and toasts (`StartMenu.tsx:119`, `ToastHost.tsx:32`) · **18–22** section headers and desktop icons (`Settings.tsx:57`, `DesktopIcon.tsx:68`) · **32–40** empty
    states. `strokeWidth`: `2` on controls, `1.75` in shell chrome, `1.5` on file-type glyphs, `1` on empty-state glyphs.
34. The manifest icon is a lucide **component reference**, typed `ComponentType<{size?, strokeWidth?, className?}>` (`contract.ts:15`). Pick the most literal glyph and alias
    on collision (`import { Calculator as CalculatorIcon }`, `calculator/src/index.ts:2`). No baked-in size or colour — core renders it at several sizes.

## 7. Accessibility floor (minimum, not aspiration)

35. Everything clickable is a real `<button type="button">`, an `<a>`, or a kit component. A `<div onClick>` row is a defect — the last one in an add-on list is
    `system-monitor/src/components/ProcessTable.tsx:141-147` (sortable column headers, keyboard-unreachable). If a row must be a `<tr>`/`<div>`, give it `tabIndex`, a key
    handler, and a `role`. When a row carries its own controls, make them **siblings** of the row button rather than nesting them inside it
    (`sticky-notes/src/StickyNotes.tsx:298-354`) — nesting forces a `stopPropagation` on every control and produces `<button>`-in-`<button>` (§42).
36. Focus must be visible, as a ring not an outline: `outline-none focus-visible:ring-primary focus-visible:ring-2 focus-visible:ring-inset` (`ui/Select.tsx:39`,
    `StartMenu.tsx:117`, `Settings.tsx:106`). `Button` ships it per variant, the ghost one too since 2026-11-19 — do not override it away. The kit `Input` rings on its own focus, with or without a `Field`, and `ScrollArea`'s viewport (it takes Tab when it overflows) rings through a layer drawn after it, since an inset ring on a scroll container paints under its rows (2026-11-19). No control falls back to the browser's outline
    (audited 2026-11-03); native checkboxes, radios, colour and range inputs take `focus-visible:outline-2 outline-primary outline-offset-2` instead. Exception (owner, 2026-11-03): a Linux window's surface has no ring; the app draws its own focus.
37. Icon-only controls need an accessible name: `aria-label` (`ToastHost.tsx:44`, `Settings.tsx:131`) or a `Tooltip`, plus `title` when it is also a mouse affordance
    (`window/Window.tsx:296`). Never ship a bare glyph button.
38. Toggles carry `aria-pressed` (`file-manager/src/components/FileList.tsx:375`); grouped toggles get `role="group"` (`taskbar/WorkspacePips.tsx:40`).
39. Lists and menus carry roles: `role="listbox"`/`option`/`aria-selected` (`CommandPalette.tsx:183,199-200`), `role="menu"`/`menuitem`/`aria-label`
    (`StartMenu.tsx:61-62,87`); virtualizer spacer rows get `aria-hidden` (`FileList.tsx:127,247`).
40. Dialogs: use core `Dialog` so you inherit base-ui's focus trap, Escape, and backdrop dismissal (`ui/Dialog.tsx:25-37`), and `autoFocus` the first field
    (`ui/PromptDialog.tsx:163`). Never portal your own modal. **A dialog that holds a form sets `disablePointerDismissal`** (Q58, brief 87): it closes with Cancel, the X or Esc, never an outside tap
    (`PromptDialog`, Calendar's `EventDialog`, the File Manager's dialogs); a confirm is the kit's `ConfirmDialog` on `AlertDialog`, which also ignores Esc while its action runs. **A dialog never runs off the screen** (2026-12-08, brief 132): the popup is at most `100dvh - 16px` high and `100vw - 16px` wide, less the taskbar's height twice (`--k-dialog-inset`, set in core's `index.css`; 0 in a kit app with no taskbar); the title band stays and the body scrolls by itself (`custom-scrollbar min-h-0 flex-1 overflow-y-auto`, as the question dialog's message does; a `ScrollArea` under a box that has only a greatest height grew as high as its content and was cut, 2026-12-30), with the space around the content inside the scrolling part, and Tab reaches a body that scrolls and has no control; Close is 44 px on a touch-only screen. **The file dialog** (`FilePicker`, brief 133) is the one box that sets its own size: under 600 px it fills the dialog's cap (places wrap above the list, name field and action at the foot); from 600 px up it is 520x340; its places, Up, rows, name field and action are 44 px on a touch-only screen. **The notification panel and toasts** (2026-12-08, brief 134): on a touch-only screen every control is 44 px (`[@media(hover:none)_and_(pointer:coarse)]:size-target`, as the kit Dialog's Close) and a row's Remove shows at rest; under 600 px the panel is the kit `BottomSheet` in a layer that ends at the taskbar's top, from 600 px up a popover at most `100vw - 16px` wide. **A popover's body is never a lazy part**: React shows suspended content at least 300 ms after the popup was placed empty, and the late content opens from the empty box's corner (a lazy part mounted closed, as the phone sheet is, is fine). **Nothing widens the page**: html and body clip overflow and body is positioned (`index.css`), so an absolutely placed popup past the edge cannot grow Chrome's layout viewport on a touch screen. A reactive media query is `useMedia(PHONE)` or `useMedia(TOUCH_ONLY)` (`shared/lib/useMedia.ts`). **The phone desktop scrolls down, never across** (2026-12-09, brief 136): `layoutIcons` sizes the rows from the icons plus the cells pinned icons cover, so no cell lands past the width; a desktop icon's label may use the whole 80 px cell and each word is its own box ending in an ellipsis, so no word breaks in the middle.
41. Anything the mouse can do the keyboard must do — Enter opens, arrows move, Escape cancels (`file-manager/src/hooks/useListKeyboardNav.ts`). Never encode meaning in colour
    alone (§10). Keep the pairs: `text-on-primary` on `bg-primary`. Under reduced motion nothing moves: every transition, animation and spinner is `motion-safe:` only, and a still busy
    state keeps its accent and its name (the File Manager's refresh and search; the kit's `motion.test.ts` holds the kit to it, 2026-11-19).

## 8. Anti-patterns in the code today — copy around these

42. **`<Tooltip>` around a `<Button>` is fine now** (fixed, brief 87, 2026-11-12): `ui/Tooltip.tsx` forwards the trigger through `render`, so the child is the trigger and no `<button>` nests inside another. (Before, `BaseTooltip.Trigger` defaulted to a `button` and the walkthrough logged invalid-HTML errors.) A trigger around a component uses `render` everywhere. **A tap opens no tooltip** (2026-12-09): the kit `Tooltip` opens on keyboard focus, but not while the last press was a touch or a pen, nor on a touch-only screen before any key, so focus a tap gives, or a closing dialog hands back, shows nothing; Tab or a key outside a text field counts as the keyboard again (`ui/Tooltip.tsx`).
43. **There are no native dialogs — every dialog is the kit's** (2026-08-07). `useUnsavedGuard` returns the themed
    `UnsavedChangesDialog` (Save / Don't Save / Cancel — render the node, `packages/ui/src/hooks/systemHooks.tsx`);
    everything else asks with `useConfirm`/`usePrompt`. `window.confirm`/`alert`/`prompt` grep to zero under `apps/`
    and `packages/` source, and any new hit is a regression: a native modal names the host browser and freezes every
    window's JS, the two hardest breaks of the "this is an OS" illusion.
44. **`file-manager` hand-rolls what core exports**: a bespoke delete confirm (`FileManager.tsx:569-596`) instead of `useConfirm`, and a custom error banner whose comment at
    :104 still claims "no toast system here" though `notify()` shipped in the notification center work (2026-07-18). Copy its _layout_ (toolbar / body / status bar), not its dialogs.
45. **`sticky-notes` was off-style — fixed by the sticky-notes work (2026-08-05)** (2026-08-05), kept here because the four defects are the ones an inherited app most often has and this is the shape of
    the fix. It had: `<div onClick>` rows (keyboard-unreachable), a raw `overflow-y-auto` instead of `ScrollArea`, `console.error` as the only failure signal, and a raw
    `<button>` where a ghost `Button` belongs. Now: rows are real `<button>`s with the controls as **siblings** (`StickyNotes.tsx:298-354`), `ScrollArea` (:261), a private
    `reportFailure()` on every mutation's `onError` (`queries/stickyNotesQueries.ts:20-27`), and kit `Button`s throughout. `useConfirm` was always right (:197) and stayed.
46. Literal colour: `norpdf/src/editor/SignatureDialog.tsx:186` (kept deliberately — it previews ink on paper and must match the PDF).
    **The Terminal's `bg-[#0d0d0e]` is fixed** (2026-08-04): its xterm theme now comes from `--k-surface`/`--k-on-surface`/`--accent` and is
    re-applied on theme or accent change. Note that a light terminal needs its own **ANSI 16** palette too — xterm's dark-tuned defaults are
    unreadable on a near-white surface, so `repl-interpreter/src/lib/xtermTheme.ts` carries one per mode, contrast-tested. Dead radius classes: `code-editor/src/CodeEditor.tsx:345,350`,
    `norpdf/src/editor/AnnotateToolbar.tsx:109,157`. the taskbar's height is `taskbarHeight()` in `windowStore.ts` (44, or 56 on a phone) and is not exported to add-ons —
    do not add a copy; size with `h-full`.

## 9. Painting on the desktop
Rules 47 and 48 (the `desktopLayer` seam, and a way back for desktop objects) are on [ui-desktop-layer.md](ui-desktop-layer.md), split out 2026-11-03.

## 10. Pre-flight checklist — all fourteen must be "yes"

1. Does the add-on import **only** `@imbatranim/core` + `lucide-react` + its declared deps, with no deep path into core?
2. Did I reuse every applicable core export (`Button`, `Input`, `Select`, `Checkbox`, `Dialog`, `ScrollArea`, `useConfirm`, `usePrompt`, `notify`, `useVirtualList`) instead of
   hand-rolling one?
3. Are **all** colours semantic token classes — zero hex, zero Tailwind palette colours, zero gradients, zero `dark:` variants, no numeric `rounded-*`, no literal `z-[N]` (the `--z-index-*` tokens)?
4. Does the accent appear only via `primary`/`on-primary`/`primary-container`, so switching accent in Settings restyles it with no code change?
5. Did I open it in **Apricot light** and **Classic dark** and confirm nothing is invisible, unreadable or clipped, and selection uses the soft fill?
6. Is type a named size (`text-label`/`text-control`/`text-body`, no `text-[Npx]`), `font-ui` for chrome and `font-content` for user prose, at toolbar density (`px-2 py-1`, `gap-1`)?
7. Is the root `flex h-full flex-col` with `min-h-0` on every flexed wrapper, and no `h-screen`/`100vh` anywhere?
8. Does scrolling happen inside a `ScrollArea` in the body — never on the window itself — with `viewportRef` wired if the list is virtualized?
9. At exactly `minSize`, is **every** control still visible and clickable without resizing, and does `defaultSize.height` fit a 720px-tall viewport minus the 44px taskbar?
10. Is every destructive action both `variant="destructive"` and gated by `confirm({ destructive: true })`?
11. Do async successes and failures reach the user through `notify({ …, appId })` rather than only a console log or a silent no-op?
12. Can I complete every task keyboard-only — tab to each control, visible `focus-visible` ring, Enter/Escape working, no `<div onClick>` as the only path?
13. Does every icon-only button have an `aria-label` or `title`, and does every list/menu/tree carry its `role` + `aria-selected`/`aria-label`?
14. Does the console stay **clean** on mount, interaction, and unmount — in particular no nested-`<button>` warning (§42) — and are `turbo typecheck`, lint, format, and `turbo build` green?
