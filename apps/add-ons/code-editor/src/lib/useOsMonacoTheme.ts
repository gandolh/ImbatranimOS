import { useEffect, useState } from "react";
import * as monaco from "monaco-editor";
import { useSystemAppearance } from "@imbatranim/ui";
import { OS_MONACO_THEME, buildMonacoTheme, documentVarResolver } from "./osMonacoTheme";

function define(mode: "light" | "dark"): void {
  monaco.editor.defineTheme(OS_MONACO_THEME, buildMonacoTheme(mode, documentVarResolver()));
}

export function useOsMonacoTheme(): string {
  const { theme, accent } = useSystemAppearance();
  const mode = theme === "dark" ? "dark" : "light";
  useState(() => define(mode));
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      define(mode);
      monaco.editor.setTheme(OS_MONACO_THEME);
    });
    return () => cancelAnimationFrame(frame);
  }, [mode, accent]);
  return OS_MONACO_THEME;
}
