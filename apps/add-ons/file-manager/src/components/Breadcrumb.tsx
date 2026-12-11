import { useLayoutEffect, useRef } from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "@imbatranim/ui";
import { TOUCH_ONLY, useMedia } from "../hooks/useMedia";

type BreadcrumbProps = {
  root: string;
  rootLabel: string;
  path: string;
  onNavigate: (path: string) => void;
  right?: React.ReactNode;
};

export function Breadcrumb({ root: _root, rootLabel, path, onNavigate, right }: BreadcrumbProps) {
  const touch = useMedia(TOUCH_ONLY);
  const rowRef = useRef<HTMLDivElement>(null);
  const parts = path ? path.split("/").filter(Boolean) : [];

  const segments: { label: string; path: string }[] = [
    { label: rootLabel, path: "" },
    ...parts.map((part, idx) => ({
      label: part,
      path: parts.slice(0, idx + 1).join("/"),
    })),
  ];

  // Every name stays whole; the row scrolls sideways and, after each navigation, shows its end (the current folder).
  useLayoutEffect(() => {
    const row = rowRef.current;
    if (row) row.scrollLeft = row.scrollWidth;
  }, [path, rootLabel]);

  return (
    <div className="border-outline-variant bg-surface-container-low flex items-center gap-2 border-b px-2 py-1">
      <div
        ref={rowRef}
        onWheel={(e) => {
          if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) e.currentTarget.scrollLeft += e.deltaY;
        }}
        className="flex min-w-0 flex-1 [scrollbar-width:none] items-center gap-0 overflow-x-auto [&::-webkit-scrollbar]:hidden"
      >
        {segments.map((seg, idx) => {
          const isLast = idx === segments.length - 1;
          return (
            <div key={seg.path} className="flex shrink-0 items-center">
              {idx > 0 && (
                <ChevronRight size={12} strokeWidth={2} className="text-on-surface-variant mx-0.5 shrink-0" />
              )}
              <button
                onClick={() => !isLast && onNavigate(seg.path)}
                className={cn(
                  "focus-visible:ring-primary font-ui text-control px-1 py-0.5 whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-inset",
                  touch && "min-h-target px-2",
                  isLast
                    ? "text-on-surface cursor-default font-semibold"
                    : "text-on-surface-variant hover:text-primary hover:bg-surface-container cursor-pointer",
                )}
              >
                {seg.label}
              </button>
            </div>
          );
        })}
      </div>
      {right && <div className="shrink-0">{right}</div>}
    </div>
  );
}
