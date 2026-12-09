import { Tooltip as BaseTooltip } from "@base-ui/react/tooltip";
import {
  isValidElement,
  useEffect,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type PointerEvent,
  type ReactElement,
  type ReactNode,
} from "react";
import { cn } from "../cn";

type TooltipProps = {
  content: ReactNode;
  children: ReactNode;
  side?: "top" | "bottom" | "left" | "right";
};

const OPEN_DELAY_MS = 400;

type TriggerProps = {
  onPointerEnter?: (event: PointerEvent<HTMLElement>) => void;
  onPointerLeave?: (event: PointerEvent<HTMLElement>) => void;
  onPointerDown?: (event: PointerEvent<HTMLElement>) => void;
  onFocus?: (event: FocusEvent<HTMLElement>) => void;
  onBlur?: (event: FocusEvent<HTMLElement>) => void;
  onKeyDown?: (event: KeyboardEvent<HTMLElement>) => void;
};

const TOUCH_ONLY = "(hover: none) and (pointer: coarse)";

let lastInput: string | null = null;
let watching = false;

function watchInput() {
  if (watching) return;
  watching = true;
  document.addEventListener(
    "pointerdown",
    (event) => {
      lastInput = event.pointerType;
    },
    true,
  );
  document.addEventListener(
    "keydown",
    (event) => {
      if (event.key === "Tab" || !typedInto(event.target)) lastInput = "keyboard";
    },
    true,
  );
}

function typedInto(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || target.matches("input, textarea, select"));
}

function touchInPlay(): boolean {
  if (lastInput === null) return typeof matchMedia === "function" && matchMedia(TOUCH_ONLY).matches;
  return lastInput === "touch" || lastInput === "pen";
}

export function Tooltip({ content, children, side = "top" }: TooltipProps) {
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLElement | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const cancel = () => window.clearTimeout(timer.current);
  useEffect(() => cancel, []);
  useEffect(watchInput, []);

  if (!isValidElement(children)) {
    return (
      <BaseTooltip.Provider delay={OPEN_DELAY_MS}>
        <BaseTooltip.Root>
          <BaseTooltip.Trigger>{children}</BaseTooltip.Trigger>
          <Popup side={side}>{content}</Popup>
        </BaseTooltip.Root>
      </BaseTooltip.Provider>
    );
  }

  const child = children as ReactElement<TriggerProps>;
  const own = child.props;
  const close = () => {
    cancel();
    setOpen(false);
  };
  const Trigger = child.type;
  const handlers = {
    onPointerEnter: (event: PointerEvent<HTMLElement>) => {
      own.onPointerEnter?.(event);
      if (event.pointerType !== "mouse") return;
      anchor.current = event.currentTarget;
      cancel();
      timer.current = window.setTimeout(() => setOpen(true), OPEN_DELAY_MS);
    },
    onPointerLeave: (event: PointerEvent<HTMLElement>) => {
      own.onPointerLeave?.(event);
      close();
    },
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      own.onPointerDown?.(event);
      close();
    },
    onFocus: (event: FocusEvent<HTMLElement>) => {
      own.onFocus?.(event);
      anchor.current = event.currentTarget;
      if (focusVisible(event.currentTarget) && !touchInPlay()) setOpen(true);
    },
    onBlur: (event: FocusEvent<HTMLElement>) => {
      own.onBlur?.(event);
      close();
    },
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      own.onKeyDown?.(event);
      if (event.key === "Escape") close();
    },
  };

  return (
    <>
      <Trigger {...own} {...handlers} />
      {open && (
        <BaseTooltip.Root open onOpenChange={(next) => (next ? undefined : close())}>
          <Popup side={side} anchor={anchor}>
            {content}
          </Popup>
        </BaseTooltip.Root>
      )}
    </>
  );
}

function focusVisible(el: HTMLElement): boolean {
  try {
    return el.matches(":focus-visible");
  } catch {
    return true;
  }
}

function Popup({
  side,
  anchor,
  children,
}: {
  side: TooltipProps["side"];
  anchor?: { current: HTMLElement | null };
  children: ReactNode;
}) {
  return (
    <BaseTooltip.Portal>
      <BaseTooltip.Positioner side={side} sideOffset={4} anchor={anchor} className="z-tooltip">
        <BaseTooltip.Popup
          className={cn(
            "border-outline-variant bg-inverse-surface rounded-control border px-2 py-1",
            "font-ui text-inverse-on-surface text-label",
            "shadow-(--k-shadow-tooltip)",
          )}
        >
          {children}
        </BaseTooltip.Popup>
      </BaseTooltip.Positioner>
    </BaseTooltip.Portal>
  );
}
