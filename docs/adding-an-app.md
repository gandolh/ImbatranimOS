# Adding an app to the desktop

Apps that open in a window are workspace packages under `apps/add-ons/`, kept apart from the OS so one can be added or removed without touching the rest of core.

1. Create `apps/add-ons/<name>/` with:
   - a `package.json` named `@imbatranim/<name>`, depending on `@imbatranim/core` and `@imbatranim/ui` (copy an existing add-on's scripts and devDependencies; it needs no lint or format scripts, because the root `eslint.config.mjs` and `prettier.config.mjs` cover every folder under `apps/add-ons/`, import rules below included);
   - a `tsconfig.json` that extends `../tsconfig.base.json`, which extends `packages/tsconfig.base.json`, the one base of the web workspaces (core, the kit and the add-ons share its compiler flags);
2. Put the app in `src/`. Components and hooks come from `@imbatranim/ui`. Everything that touches the machine comes from the `system` handle the desktop injects (`useSystem()` from `@imbatranim/ui`): `fs`, `http`, `window`, `intents`, `shortcuts`, `appearance`, `sound`, `schedule`, `notify` and `on`. From `@imbatranim/core` you may import types only. An app that makes sound follows the tray's volume: it plays at its own volume times `system.sound.get().volume`, stays silent while `muted`, and listens for `sound-changed` (`useSystemSound()` does all three). An app that makes no sound needs nothing. An app that lists files asks `system.appearance.fileIconUrl?.(fileIconNames(type, path), size)` for each icon and hands the address to `ThemeIcon`, with its own icon inside: that one is drawn under the desktop's own set, while the theme's picture loads, and when the theme has none. An app with text that can be lost calls `useUnsavedGuard(dirty, name, save)` and renders what it returns: the window then asks before it closes, and so does Log off. The hook marks the window with `system.window.setUnsaved?.(true)`, and Log off asks the marked windows only. An app that asks with its own `onCloseRequest` guard makes that call itself; the call is optional, since an older desktop doesn't have it.
3. Export `manifest: AddonManifest` from `src/index.ts`: an id, a name, an icon, a lazy-loaded component and window sizes. Optional fields add command-palette sources, a background component or a desktop layer. `apps/add-ons/clock/src/index.ts` is a short example.
4. Register it in `apps/core/src/manifest.ts`, the one file in core that knows about add-ons: one import and one entry in `MANIFESTS`. Then run `npm install` at the repo root to link the workspace.

Nothing else in core changes. ESLint enforces the boundaries: a value import from `@imbatranim/core` in an add-on is an error, add-ons cannot import each other, and core imports add-ons only in `manifest.ts`.

The rules for how an app should look and behave (tokens, dialogs, empty states, the accessibility floor) are in [corpus/wiki/ui-conventions.md](../corpus/wiki/ui-conventions.md). Why apps get a handle instead of importing the OS is in [corpus/wiki/os-layering.md](../corpus/wiki/os-layering.md).

To ship an app from another repository instead, without changing this one, see [marketplace/README.md](../marketplace/README.md).
