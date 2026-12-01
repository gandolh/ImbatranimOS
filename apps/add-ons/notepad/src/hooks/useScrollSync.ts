import { useEffect } from "react";
import { anchorsFromLineTops, mapScroll, normalizeAnchors, type Anchor } from "../lib/scrollSync";

export function useScrollSync({
  editor,
  preview,
  lineTops,
  enabled,
}: {
  editor: HTMLTextAreaElement | null;
  preview: HTMLElement | null;
  lineTops: number[];
  enabled: boolean;
}): void {
  useEffect(() => {
    const editorEl = editor;
    const previewEl = preview;
    if (!enabled || !editorEl || !previewEl || lineTops.length === 0) return;

    const editorAnchors = normalizeAnchors(anchorsFromLineTops(lineTops));
    let previewAnchors: Anchor[] = [];
    let collectedAt = 0;
    let lockedUntil = 0;
    let lockedElement: EventTarget | null = null;

    const collectPreviewAnchors = (): Anchor[] => {
      const base = previewEl.getBoundingClientRect().top - previewEl.scrollTop;
      const found: Anchor[] = [];
      for (const el of previewEl.querySelectorAll<HTMLElement>("[data-src-line]")) {
        const line = Number(el.dataset.srcLine);
        if (!Number.isFinite(line)) continue;
        found.push({ line, top: el.getBoundingClientRect().top - base });
      }
      return normalizeAnchors(found);
    };

    const freshPreviewAnchors = (now: number): Anchor[] => {
      if (now - collectedAt > 400 || previewAnchors.length === 0) {
        previewAnchors = collectPreviewAnchors();
        collectedAt = now;
      }
      return previewAnchors;
    };

    const sync = (from: HTMLElement, to: HTMLElement, fromAnchors: Anchor[], toAnchors: Anchor[]) => {
      const target = mapScroll(
        { anchors: fromAnchors, scrollTop: from.scrollTop },
        { anchors: toAnchors, scrollHeight: to.scrollHeight, clientHeight: to.clientHeight },
      );
      if (Math.abs(to.scrollTop - target) < 1) return;
      lockedElement = to;
      lockedUntil = Date.now() + 150;
      to.scrollTop = target;
    };

    const onEditorScroll = () => {
      const now = Date.now();
      if (lockedElement === editorEl && now < lockedUntil) return;
      sync(editorEl, previewEl, editorAnchors, freshPreviewAnchors(now));
    };

    const onPreviewScroll = () => {
      const now = Date.now();
      if (lockedElement === previewEl && now < lockedUntil) return;
      sync(previewEl, editorEl, freshPreviewAnchors(now), editorAnchors);
    };

    editorEl.addEventListener("scroll", onEditorScroll, { passive: true });
    previewEl.addEventListener("scroll", onPreviewScroll, { passive: true });
    return () => {
      editorEl.removeEventListener("scroll", onEditorScroll);
      previewEl.removeEventListener("scroll", onPreviewScroll);
    };
  }, [editor, preview, lineTops, enabled]);
}
