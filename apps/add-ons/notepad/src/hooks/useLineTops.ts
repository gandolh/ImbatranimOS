import { useCallback, useEffect, useState } from "react";

export const MAX_SYNC_LINES = 4000;

const COPIED_STYLES = [
  "fontFamily",
  "fontSize",
  "fontWeight",
  "fontStyle",
  "letterSpacing",
  "lineHeight",
  "textTransform",
  "textIndent",
  "wordSpacing",
  "paddingTop",
  "paddingRight",
  "paddingBottom",
  "paddingLeft",
  "tabSize",
  "overflowWrap",
  "wordBreak",
] as const;

function buildMirror(source: HTMLTextAreaElement): HTMLDivElement {
  const mirror = document.createElement("div");
  const computed = window.getComputedStyle(source);
  for (const key of COPIED_STYLES) {
    mirror.style[key] = computed[key];
  }
  mirror.style.position = "absolute";
  mirror.style.top = "0";
  mirror.style.left = "0";
  mirror.style.visibility = "hidden";
  mirror.style.pointerEvents = "none";
  mirror.style.whiteSpace = "pre-wrap";
  mirror.style.boxSizing = "border-box";
  mirror.style.border = "none";
  mirror.setAttribute("aria-hidden", "true");
  return mirror;
}

function measureTops(source: HTMLTextAreaElement, mirror: HTMLDivElement): number[] {
  mirror.style.width = `${source.clientWidth}px`;
  const lines = source.value.split("\n");
  mirror.replaceChildren(
    ...lines.map((line) => {
      const block = document.createElement("div");
      block.textContent = line === "" ? "​" : line;
      return block;
    }),
  );
  return [...mirror.children].map((child) => (child as HTMLElement).offsetTop);
}

export function useLineTops(textarea: HTMLTextAreaElement | null, text: string, enabled: boolean): number[] {
  const [lineTops, setLineTops] = useState<number[]>([]);

  const measure = useCallback(() => {
    if (!textarea || !enabled) return;
    if (textarea.value.split("\n").length > MAX_SYNC_LINES) {
      setLineTops((prev) => (prev.length === 0 ? prev : []));
      return;
    }
    const mirror = buildMirror(textarea);
    document.body.append(mirror);
    try {
      const next = measureTops(textarea, mirror);
      setLineTops((prev) => (prev.length === next.length && prev.every((top, i) => top === next[i]) ? prev : next));
    } finally {
      mirror.remove();
    }
  }, [textarea, enabled]);

  useEffect(() => {
    if (!textarea || !enabled) return;
    let frame = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    });
    observer.observe(textarea);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [textarea, enabled, measure]);

  useEffect(() => {
    if (!textarea || !enabled) return;
    const timer = setTimeout(measure, 200);
    return () => clearTimeout(timer);
  }, [text, textarea, enabled, measure]);

  return lineTops;
}
