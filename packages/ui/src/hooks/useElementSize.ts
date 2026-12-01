import { useCallback, useState } from "react";

export type ElementSize = { width: number; height: number };

/**
 * The ref callback's own type. It really does return a cleanup — typing it as
 * `void` would compile at the call site (React accepts either) but would silently
 * drop the `disconnect()` for anyone composing it with a second ref, which Slides
 * does.
 */
export type ElementSizeRef = (el: HTMLElement | null) => void | (() => void);

export function useElementSize(): [ElementSize, ElementSizeRef] {
  const [size, setSize] = useState<ElementSize>({ width: 0, height: 0 });

  const apply = useCallback((next: ElementSize) => {
    setSize((prev) => (prev.width === next.width && prev.height === next.height ? prev : next));
  }, []);

  const ref = useCallback<ElementSizeRef>(
    (el) => {
      if (!el) {
        return;
      }
      const rect = el.getBoundingClientRect();
      apply({ width: rect.width, height: rect.height });
      const observer = new ResizeObserver((entries) => {
        const box = entries[0]?.contentRect;
        if (box) apply({ width: box.width, height: box.height });
      });
      observer.observe(el);
      return () => observer.disconnect();
    },
    [apply],
  );

  return [size, ref];
}
