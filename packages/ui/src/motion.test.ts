/// <reference types="node" />
import { readdirSync, readFileSync } from "fs";
import { join, relative } from "path";
import { describe, expect, it } from "vitest";

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sources(path);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

const code = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

const MOTION = /(?<![\w:-])((?:[\w[\]=-]+:)*)(transition(?:-[a-z]+)?|animate-[a-z-]+)(?![\w-])/g;

function unguarded(text: string): string[] {
  return [...code(text).matchAll(MOTION)]
    .filter(([, variants, cls]) => cls !== "transition-none" && !variants.split(":").includes("motion-safe"))
    .map(([whole]) => whole);
}

describe("motion in the kit", () => {
  it("finds a class that is not behind motion-safe:", () => {
    expect(unguarded('cn("transition-colors outline-none", "hover:animate-spin")')).toEqual([
      "transition-colors",
      "hover:animate-spin",
    ]);
    expect(unguarded('"motion-safe:transition-colors transition-none motion-safe:hover:animate-spin"')).toEqual([]);
    expect(unguarded("/* a transition-colors in prose */\n// transition-opacity\nconst onTransitionEnd = 1;")).toEqual(
      [],
    );
  });

  it("puts every transition and animation behind motion-safe:", () => {
    const found = sources(__dirname).flatMap((file) =>
      unguarded(readFileSync(file, "utf8")).map((cls) => `${relative(__dirname, file)}: ${cls}`),
    );
    expect(found).toEqual([]);
  });
});
