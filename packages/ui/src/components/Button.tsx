import { Button as BaseButton } from "@base-ui/react/button";
import { isValidElement, type ComponentProps } from "react";
import { cn } from "../cn";

type Variant = "default" | "primary" | "selected" | "ghost" | "destructive";
type Size = "sm" | "md";

type ButtonProps = Omit<ComponentProps<typeof BaseButton>, "variant" | "size"> & {
  variant?: Variant;
  size?: Size;
};

const variantClasses: Record<Variant, string> = {
  default:
    "bg-surface-container-low border-outline-variant text-on-surface " +
    "hover:bg-surface-container-high active:bg-surface-container " +
    "focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset",
  primary:
    "bg-primary border-primary text-on-primary " +
    "hover:brightness-110 active:brightness-95 " +
    "disabled:bg-surface-container-high disabled:border-outline-variant disabled:text-on-surface-variant disabled:opacity-100 disabled:brightness-100 " +
    "focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 focus-visible:ring-offset-surface",
  selected:
    "bg-primary-container border-primary text-on-primary-container " +
    "hover:brightness-110 active:brightness-95 " +
    "focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 focus-visible:ring-offset-surface",
  ghost:
    "bg-transparent border-transparent text-on-surface hover:bg-surface-container hover:border-outline-variant " +
    "focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset",
  destructive:
    "bg-transparent border-error text-error " +
    "hover:bg-error hover:text-on-error active:brightness-95 " +
    "focus-visible:ring-2 focus-visible:ring-error focus-visible:ring-inset",
};

const sizeClasses: Record<Size, string> = {
  sm: "px-2 py-1 text-label",
  md: "px-3 py-1.5 text-control",
};

export function Button({ variant = "default", size = "md", className, children, ...props }: ButtonProps) {
  const ownMinWidth = typeof className === "string" && /(?:^|\s)min-w-/.test(className);
  const iconOnly = isValidElement(children) && !ownMinWidth;
  return (
    <BaseButton
      className={cn(
        "font-ui rounded-control inline-flex cursor-pointer items-center gap-1.5 border font-medium",
        "transition-none outline-none select-none",
        "disabled:cursor-not-allowed disabled:opacity-50",
        "[@media(hover:none)_and_(pointer:coarse)]:min-h-target",
        iconOnly &&
          "[@media(hover:none)_and_(pointer:coarse)]:min-w-target [@media(hover:none)_and_(pointer:coarse)]:justify-center [@media(hover:none)_and_(pointer:coarse)]:[&>svg:only-child]:mx-auto",
        variantClasses[variant],
        sizeClasses[size],
        className,
      )}
      {...props}
    >
      {children}
    </BaseButton>
  );
}
