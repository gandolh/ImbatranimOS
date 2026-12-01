import { useVirtualizer, type Virtualizer } from "@tanstack/react-virtual";

export type VirtualList<TItemElement extends Element = HTMLElement> = Virtualizer<HTMLElement, TItemElement>;

type UseVirtualListArgs = {
  count: number;
  getScrollElement: () => HTMLElement | null;
  estimateSize?: (index: number) => number;
  overscan?: number;
  scrollMargin?: number;
};

export function useVirtualList<TItemElement extends Element = HTMLElement>({
  count,
  getScrollElement,
  estimateSize,
  overscan = 8,
  scrollMargin = 0,
}: UseVirtualListArgs): Virtualizer<HTMLElement, TItemElement> {
  // eslint-disable-next-line react-hooks/incompatible-library
  return useVirtualizer<HTMLElement, TItemElement>({
    count,
    getScrollElement,
    estimateSize: estimateSize ?? (() => 32),
    overscan,
    scrollMargin,
  });
}
