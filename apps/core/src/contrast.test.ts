/// <reference types="node" />
import { readFileSync } from "fs";
import { join } from "path";
import { createElement, type ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as Kit from "@imbatranim/ui";
import { ACCENT_PRESETS, MODE_PREFERENCES, resolveMode, type Mode, type ThemeId } from "./shared/store/appearanceStore";

const indexCss = readFileSync(join(__dirname, "index.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

function tokens(theme: ThemeId, mode: Mode): Record<string, string> {
  const selector = `[data-os-theme="${theme}"][data-theme="${mode}"]`;
  const block = [...indexCss.matchAll(/([^{}]+)\{([^{}]*)\}/g)].find(([, sel]) =>
    sel.split(",").some((s) => s.trim() === selector),
  );
  if (!block) throw new Error(`no token block for ${selector}`);
  const hex = Object.fromEntries(
    [...block[2].matchAll(/--k-([a-z-]+)\s*:\s*(#[0-9a-f]{6})\s*;/g)].map((m) => [m[1], m[2]]),
  );
  const aliases = [...block[2].matchAll(/--k-([a-z-]+)\s*:\s*var\(--k-([a-z-]+)\)\s*;/g)].map((m) => [m[1], hex[m[2]]]);
  return { ...hex, ...Object.fromEntries(aliases.filter(([, v]) => v !== undefined)) };
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const SURFACES = [
  "surface",
  "surface-dim",
  "surface-bright",
  "surface-container-lowest",
  "surface-container-low",
  "surface-container",
  "surface-container-high",
  "surface-container-highest",
];

const ACCENT_TEXT_SURFACES = [
  "surface",
  "surface-container-lowest",
  "surface-container-low",
  "surface-container",
  "surface-container-high",
];

const MODES: Mode[] = ["light", "dark"];
const AA = 4.5;

describe("the modes the contrast checks cover", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("are every mode a preference can paint, System included", () => {
    const painted = new Set<Mode>();
    for (const preference of MODE_PREFERENCES) {
      for (const dark of [false, true]) {
        vi.stubGlobal("window", { matchMedia: () => ({ matches: dark }) });
        painted.add(resolveMode(preference));
      }
    }
    expect([...painted].sort()).toEqual([...MODES].sort());
  });
});

describe("Apricot", () => {
  for (const mode of MODES) {
    describe(`${mode}`, () => {
      const k = tokens("apricot", mode);

      it("has every surface token", () => {
        for (const s of SURFACES) expect(k[s], s).toMatch(/^#/);
      });

      it("keeps text and secondary text at 4.5:1 on every surface", () => {
        for (const s of SURFACES) {
          expect(contrast(k["on-surface"], k[s]), `on-surface on ${s}`).toBeGreaterThanOrEqual(AA);
          expect(contrast(k["on-surface-variant"], k[s]), `on-surface-variant on ${s}`).toBeGreaterThanOrEqual(AA);
        }
      });

      for (const preset of ACCENT_PRESETS.apricot) {
        const a = preset[mode];

        it(`${preset.name}: strong reads as text on the surfaces`, () => {
          for (const s of ACCENT_TEXT_SURFACES) {
            expect(contrast(a.strong, k[s]), `strong on ${s}`).toBeGreaterThanOrEqual(AA);
          }
        });

        it(`${preset.name}: both pairs read`, () => {
          expect(contrast(a.strongOn, a.strong), "strongOn on strong").toBeGreaterThanOrEqual(AA);
          expect(contrast(a.softOn, a.soft), "softOn on soft").toBeGreaterThanOrEqual(AA);
        });
      }
    });
  }
});

function hue(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  if (d === 0) return 0;
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
}

const RING = 3;

describe("Classic", () => {
  const dark = tokens("classic", "dark");

  for (const preset of ACCENT_PRESETS.classic) {
    it(`light: white on ${preset.name}`, () => {
      const a = preset.light;
      expect(a.strongOn).toBe("#ffffff");
      expect(contrast(a.strongOn, a.strong)).toBeGreaterThanOrEqual(AA);
      expect(a.soft).toBe(a.strong);
      expect(a.softOn).toBe(a.strongOn);
    });

    it(`dark: ${preset.name} reads as text and as a ring on every surface up to high`, () => {
      const a = preset.dark;
      for (const s of ACCENT_TEXT_SURFACES) {
        expect(contrast(a.strong, dark[s]), `as text on ${s}`).toBeGreaterThanOrEqual(AA);
        expect(contrast(a.strong, dark[s]), `as a ring on ${s}`).toBeGreaterThanOrEqual(RING);
      }
      expect(contrast(a.strongOn, a.strong), "its ink on the fill").toBeGreaterThanOrEqual(AA);
      expect(a.soft).toBe(a.strong);
      expect(a.softOn).toBe(a.strongOn);
    });

    it(`dark: ${preset.name} keeps its hue`, () => {
      const turn = Math.abs(hue(preset.dark.strong) - hue(preset.light.strong));
      expect(Math.min(turn, 360 - turn)).toBeLessThanOrEqual(3);
    });
  }
});

const EDGE = 3;
const THEMES: ThemeId[] = ["apricot", "classic"];

describe("every theme and mode", () => {
  for (const theme of THEMES) {
    for (const mode of MODES) {
      describe(`${theme} ${mode}`, () => {
        const k = tokens(theme, mode);

        it("reads text on the error fill and on the error container", () => {
          expect(contrast(k["on-error"], k.error), "on-error on error").toBeGreaterThanOrEqual(AA);
          expect(
            contrast(k["on-error-container"], k["error-container"]),
            "on-error-container on error-container",
          ).toBeGreaterThanOrEqual(AA);
        });

        it("draws a control's edge at 3:1 on the foot band, a field, a checkbox and a window", () => {
          for (const s of ["surface-container", "surface-container-lowest", "surface-container-low"]) {
            expect(contrast(k.outline, k[s]), `outline on ${s}`).toBeGreaterThanOrEqual(EDGE);
          }
        });

        for (const preset of ACCENT_PRESETS[theme]) {
          it(`${preset.name}: a selected thing reads, and its edge shows on the panels`, () => {
            const a = preset[mode];
            expect(contrast(a.softOn, a.soft), "softOn on soft").toBeGreaterThanOrEqual(AA);
            for (const s of ["surface-container-low", "surface-container"]) {
              expect(contrast(a.strong, k[s]), `edge on ${s}`).toBeGreaterThanOrEqual(EDGE);
            }
          });
        }

        it("sets the apps' desk one step below their panels, with text that reads on it", () => {
          expect(k.desk, "the desk token").toMatch(/^#/);
          expect(k.desk).toBe(mode === "light" ? k["surface-container"] : k["surface-container-lowest"]);
          expect(luminance(k.desk)).toBeLessThan(luminance(k["surface-container-low"]));
          expect(contrast(k["on-surface"], k.desk), "on-surface on desk").toBeGreaterThanOrEqual(AA);
          expect(contrast(k["on-surface-variant"], k.desk), "on-surface-variant on desk").toBeGreaterThanOrEqual(AA);
        });
      });
    }
  }
});

type PackIcon = ComponentType<{ size?: number }> & { tile: string };

const PACK_ICONS = (Object.values(Kit) as unknown[]).filter(
  (v): v is PackIcon => typeof v === "function" && typeof (v as { tile?: unknown }).tile === "string",
);

/** The `--k-icon-*` tokens an icon paints with, without the `--k-` prefix. */
function paints(Icon: PackIcon): string[] {
  return [...renderToStaticMarkup(createElement(Icon, { size: 24 })).matchAll(/var\(--k-(icon-[a-z-]+)\)/g)].map(
    (m) => m[1],
  );
}

const PACK_TOKENS = [...new Set(PACK_ICONS.flatMap(paints))];

/** The floors in design/icon-pack/DESIGN.md: the tile on every surface, the figure on the tile, a mark on the figure. */
const TILE_ON_SURFACE = 3;
const FIGURE_ON_TILE = 3;

describe("the app icon pack", () => {
  it("has the 17 built-in apps' icons", () => {
    expect(PACK_ICONS).toHaveLength(17);
  });

  for (const theme of THEMES) {
    for (const mode of MODES) {
      it(`has a colour for every token it paints with in ${theme} ${mode}`, () => {
        const k = tokens(theme, mode);
        expect(PACK_TOKENS.length).toBeGreaterThan(0);
        for (const t of PACK_TOKENS) expect(k[t], `--k-${t}`).toMatch(/^#[0-9a-f]{6}$/);
      });

      it(`clears the pack's contrast floors in ${theme} ${mode}`, () => {
        const k = tokens(theme, mode);
        for (const Icon of PACK_ICONS) {
          const used = new Set(paints(Icon));
          const tile = k[Icon.tile.replace(/^var\(--k-(.+)\)$/, "$1")];
          for (const s of SURFACES) {
            expect(contrast(tile, k[s]), `${Icon.name}'s tile on ${s}`).toBeGreaterThanOrEqual(TILE_ON_SURFACE);
          }
          for (const figure of ["icon-paper", "icon-screen"].filter((t) => used.has(t))) {
            expect(contrast(k[figure], tile), `${Icon.name}'s ${figure} on its tile`).toBeGreaterThanOrEqual(
              FIGURE_ON_TILE,
            );
          }
          for (const t of used) {
            if (t.endsWith("-deep"))
              expect(contrast(k[t], k["icon-paper"]), `${Icon.name}'s ${t}`).toBeGreaterThanOrEqual(AA);
            if (t.endsWith("-pastel"))
              expect(contrast(k[t], k["icon-screen"]), `${Icon.name}'s ${t}`).toBeGreaterThanOrEqual(AA);
          }
          if (used.has("icon-screen") && used.has("icon-paper")) {
            expect(
              contrast(k["icon-paper"], k["icon-screen"]),
              `${Icon.name}'s paper on its screen`,
            ).toBeGreaterThanOrEqual(AA);
          }
        }
      });
    }
  }
});
