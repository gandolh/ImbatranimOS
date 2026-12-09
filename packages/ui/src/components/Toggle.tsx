import { Toggle as BaseToggle } from "@base-ui/react/toggle";
import { ToggleGroup as BaseToggleGroup } from "@base-ui/react/toggle-group";
import type { ComponentProps } from "react";
import { cn } from "../cn";

type ToggleProps = Omit<ComponentProps<typeof BaseToggle>, "className"> & {
  className?: string | ((state: { pressed: boolean }) => string);
};

export function Toggle({ className, ...props }: ToggleProps) {
  return (
    <BaseToggle
      {...props}
      className={(state) =>
        cn(
          "[@media(hover:none)_and_(pointer:coarse)]:min-h-target outline-none",
          !props.render &&
            "[@media(hover:none)_and_(pointer:coarse)]:min-w-target [@media(hover:none)_and_(pointer:coarse)]:[&>svg:only-child]:mx-auto",
          typeof className === "function" ? className({ pressed: state.pressed }) : className,
        )
      }
    />
  );
}

type ToggleGroupProps = Omit<ComponentProps<typeof BaseToggleGroup>, "className" | "onValueChange"> & {
  className?: string;
  onValueChange?: (value: string[]) => void;
  keepOne?: boolean;
};

export function ToggleGroup({ className, keepOne = false, onValueChange, ...props }: ToggleGroupProps) {
  return (
    <BaseToggleGroup
      {...props}
      className={cn(className)}
      onValueChange={(next) => {
        if (keepOne && next.length === 0) return;
        onValueChange?.(next);
      }}
    />
  );
}
