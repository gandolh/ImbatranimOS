import { ScrollArea as BaseScrollArea } from "@base-ui/react/scroll-area";
import type { ReactNode, Ref } from "react";
import { cn } from "../cn";

type ScrollAreaProps = {
  children: ReactNode;
  className?: string;
  orientation?: "vertical" | "horizontal" | "both";
  viewportRef?: Ref<HTMLDivElement>;
};

export function ScrollArea({ children, className, orientation = "vertical", viewportRef }: ScrollAreaProps) {
  return (
    <BaseScrollArea.Root className={cn("overflow-hidden", className)}>
      <BaseScrollArea.Viewport ref={viewportRef} className="peer h-full w-full outline-none">
        <BaseScrollArea.Content className={orientation === "vertical" ? "min-w-0!" : undefined}>
          {children}
        </BaseScrollArea.Content>
      </BaseScrollArea.Viewport>

      {(orientation === "vertical" || orientation === "both") && (
        <BaseScrollArea.Scrollbar
          orientation="vertical"
          className="border-outline-variant bg-surface-container flex w-2 touch-none border-l p-px"
        >
          <BaseScrollArea.Thumb className="bg-outline-variant hover:bg-outline w-full" />
        </BaseScrollArea.Scrollbar>
      )}

      {(orientation === "horizontal" || orientation === "both") && (
        <BaseScrollArea.Scrollbar
          orientation="horizontal"
          className="border-outline-variant bg-surface-container flex h-2 touch-none border-t p-px"
        >
          <BaseScrollArea.Thumb className="bg-outline-variant hover:bg-outline h-full" />
        </BaseScrollArea.Scrollbar>
      )}

      {orientation === "both" && <BaseScrollArea.Corner className="bg-surface-container" />}

      <span
        aria-hidden
        className="peer-focus-visible:ring-primary pointer-events-none absolute inset-0 rounded-[inherit] peer-focus-visible:ring-2 peer-focus-visible:ring-inset"
      />
    </BaseScrollArea.Root>
  );
}
