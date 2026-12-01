/// <reference types="node" />
import { readFileSync } from "fs";
import { join } from "path";
import { compile } from "tailwindcss";
import { describe, expect, it } from "vitest";

const BEFORE: [string, string][] = [
  ["--color-surface", "var(--k-surface)"],
  ["--color-surface-dim", "var(--k-surface-dim)"],
  ["--color-surface-bright", "var(--k-surface-bright)"],
  ["--color-surface-container-lowest", "var(--k-surface-container-lowest)"],
  ["--color-surface-container-low", "var(--k-surface-container-low)"],
  ["--color-surface-container", "var(--k-surface-container)"],
  ["--color-surface-container-high", "var(--k-surface-container-high)"],
  ["--color-surface-container-highest", "var(--k-surface-container-highest)"],
  ["--color-on-surface", "var(--k-on-surface)"],
  ["--color-on-surface-variant", "var(--k-on-surface-variant)"],
  ["--color-inverse-surface", "var(--k-inverse-surface)"],
  ["--color-inverse-on-surface", "var(--k-inverse-on-surface)"],
  ["--color-outline", "var(--k-outline)"],
  ["--color-outline-variant", "var(--k-outline-variant)"],
  ["--color-background", "var(--k-surface)"],
  ["--color-on-background", "var(--k-on-surface)"],
  ["--color-surface-variant", "var(--k-surface-container-high)"],
  ["--color-desk", "var(--k-desk)"],
  ["--color-surface-tint", "var(--accent)"],
  ["--color-primary", "var(--accent)"],
  ["--color-on-primary", "var(--accent-on)"],
  ["--color-primary-container", "var(--accent-soft)"],
  ["--color-on-primary-container", "var(--accent-soft-on)"],
  ["--color-inverse-primary", "var(--accent)"],
  ["--color-heritage", "var(--accent)"],
  ["--color-secondary", "var(--k-on-surface-variant)"],
  ["--color-on-secondary", "var(--k-surface)"],
  ["--color-secondary-container", "var(--k-surface-container-high)"],
  ["--color-on-secondary-container", "var(--k-on-surface)"],
  ["--color-tertiary", "var(--k-on-surface-variant)"],
  ["--color-on-tertiary", "var(--k-surface)"],
  ["--color-tertiary-container", "var(--k-surface-container-high)"],
  ["--color-on-tertiary-container", "var(--k-on-surface)"],
  ["--color-error", "var(--k-error)"],
  ["--color-on-error", "var(--k-on-error)"],
  ["--color-error-container", "var(--k-error-container)"],
  ["--color-on-error-container", "var(--k-on-error-container)"],
  ["--font-ui", "var(--k-font-ui)"],
  ["--font-display", "var(--k-font-display)"],
  ["--font-content", '"Inter", ui-sans-serif, system-ui, sans-serif'],
  ["--radius-window", "var(--k-radius-window)"],
  ["--radius-menu", "var(--k-radius-menu)"],
  ["--radius-control", "var(--k-radius-control)"],
  ["--radius-item", "var(--k-radius-item)"],
  ["--radius-tile", "var(--k-radius-tile)"],
  ["--radius-small", "var(--k-radius-small)"],
  ["--color-scrim", "#00000080"],
  ["--z-index-palette-scrim", "900"],
  ["--z-index-palette", "901"],
  ["--z-index-popover", "1000"],
  ["--z-index-scrim", "1000"],
  ["--z-index-dialog", "1001"],
  ["--z-index-select", "1002"],
  ["--z-index-tooltip", "1100"],
  ["--z-index-toast", "8500"],
  ["--z-index-taskbar", "9000"],
  ["--z-index-start", "9001"],
  ["--z-index-lock", "9999"],
  ["--z-index-menu", "10000"],
  ["--z-index-switcher", "10001"],
  ["--text-nano", "8px"],
  ["--text-micro", "9px"],
  ["--text-tiny", "10px"],
  ["--text-label", "11px"],
  ["--text-label--line-height", "15px"],
  ["--text-control", "12px"],
  ["--text-control--line-height", "16px"],
  ["--text-body", "13px"],
  ["--text-body--line-height", "18px"],
  ["--text-subhead", "14px"],
  ["--text-lead", "15px"],
  ["--text-lead--line-height", "18px"],
  ["--text-index", "16px"],
  ["--text-index--line-height", "20px"],
  ["--text-title", "17px"],
  ["--text-title--line-height", "22px"],
  ["--text-display-sm", "26px"],
  ["--text-display", "32px"],
  ["--text-display-lg", "36px"],
  ["--text-display-xl", "40px"],
  ["--text-note", "11.375px"],
  ["--text-note--line-height", "calc(1.25 / 0.875)"],
  ["--text-prose", "13px"],
  ["--text-prose--line-height", "1.5"],
  ["--text-heading", "19.5px"],
  ["--text-heading--line-height", "calc(2 / 1.5)"],
  ["--text-headline", "24px"],
  ["--text-headline--line-height", "30px"],
  ["--spacing", "0.203125rem"],
  ["--spacing-half", "4px"],
  ["--spacing-base", "8px"],
  ["--spacing-double", "16px"],
  ["--spacing-window-padding", "12px"],
  ["--spacing-container-gap", "8px"],
  ["--container-navigator", "132px"],
  ["--container-navigator-max", "220px"],
  ["--container-inspector", "272px"],
  ["--container-inspector-strip", "48px"],
  ["--container-annotate", "232px"],
  ["--container-pdf-strip", "56px"],
  ["--container-popover", "264px"],
  ["--container-pdf-navigator", "200px"],
  ["--spacing-appbar", "40px"],
  ["--spacing-appbar-phone", "48px"],
  ["--spacing-statusbar", "32px"],
  ["--spacing-statusbar-phone", "48px"],
  ["--spacing-bottombar", "56px"],
  ["--spacing-target", "44px"],
];

const SRC = __dirname;
const indexCss = readFileSync(join(SRC, "index.css"), "utf8");
const themeCss = readFileSync(join(SRC, "../../../packages/ui/src/theme.css"), "utf8");

function declarations(css: string): [string, string][] {
  const bare = css.replace(/\/\*[\s\S]*?\*\//g, "");
  return [...bare.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()] as [string, string]);
}

describe("the theme tokens moved into the kit", () => {
  it("index.css imports the kit theme and declares no @theme of its own", () => {
    expect(indexCss).toContain('@import "../../../packages/ui/src/theme.css";');
    expect(indexCss.replace(/\/\*[\s\S]*?\*\//g, "")).not.toMatch(/@theme\b/);
  });

  it("holds exactly the tokens index.css had, with the same values, in one static block", () => {
    expect(themeCss.match(/@theme\b[^{]*\{/g)).toEqual(["@theme static {"]);
    expect(declarations(themeCss)).toEqual(BEFORE);
  });

  it("emits every token as a CSS variable even when no class uses it", async () => {
    const compiler = await compile(`${themeCss}\n@tailwind utilities;`);
    const built = declarations(compiler.build([]));
    expect(built).toEqual(BEFORE);
  });

  it("resolves a kit app's utility to the desktop's variable", async () => {
    const compiler = await compile(`${themeCss}\n@tailwind utilities;`);
    const css = compiler.build([
      ["bg", "surface-tint"].join("-"),
      ["text", "on-tertiary-container"].join("-"),
      ["p", "window-padding"].join("-"),
    ]);
    expect(css).toContain("background-color: var(--color-surface-tint)");
    expect(css).toContain("color: var(--color-on-tertiary-container)");
    expect(css).toContain("padding: var(--spacing-window-padding)");
  });
});
