import { Tabs as BaseTabs } from "@base-ui/react/tabs";
import type { ComponentProps } from "react";
import { cn } from "../cn";

type WithClass<P, S = never> = Omit<P, "className"> & { className?: string | ((state: S) => string) };

export function Tabs(props: ComponentProps<typeof BaseTabs.Root>) {
  return <BaseTabs.Root {...props} />;
}

export function TabsList({
  className,
  ...props
}: Omit<ComponentProps<typeof BaseTabs.List>, "className"> & { className?: string }) {
  return <BaseTabs.List activateOnFocus {...props} className={cn(className)} />;
}

export function Tab({ className, ...props }: WithClass<ComponentProps<typeof BaseTabs.Tab>, { active: boolean }>) {
  return (
    <BaseTabs.Tab
      {...props}
      className={(state) =>
        cn(
          "[@media(hover:none)_and_(pointer:coarse)]:min-h-target outline-none",
          typeof className === "function" ? className({ active: state.active }) : className,
        )
      }
    />
  );
}

export function TabsPanel({
  className,
  ...props
}: Omit<ComponentProps<typeof BaseTabs.Panel>, "className"> & { className?: string }) {
  return <BaseTabs.Panel {...props} className={cn("outline-none", className)} />;
}
