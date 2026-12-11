import { Checkbox as BaseCheckbox } from "@base-ui/react/checkbox";
import type { ComponentProps } from "react";
import { cn } from "../cn";

type CheckboxProps = ComponentProps<typeof BaseCheckbox.Root> & {
  label?: string;
  labelClassName?: string;
};

export function Checkbox({ label, labelClassName, className, id, ...props }: CheckboxProps) {
  return (
    <label
      className={cn(
        "font-content text-on-surface text-body flex cursor-pointer items-center gap-2 select-none",
        labelClassName,
      )}
    >
      <BaseCheckbox.Root
        id={id}
        className={cn(
          "border-outline bg-surface-container-lowest flex h-4 w-4 shrink-0 items-center justify-center border",
          "rounded-small",
          "outline-none motion-safe:transition-colors",
          "focus-visible:ring-primary focus-visible:ring-offset-surface focus-visible:ring-2 focus-visible:ring-offset-1",
          "data-[checked]:border-primary data-[checked]:bg-primary-container",
          "data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50",
          "[@media(hover:none)_and_(pointer:coarse)]:before:size-target [@media(hover:none)_and_(pointer:coarse)]:relative [@media(hover:none)_and_(pointer:coarse)]:size-[20px] [@media(hover:none)_and_(pointer:coarse)]:before:absolute [@media(hover:none)_and_(pointer:coarse)]:before:top-1/2 [@media(hover:none)_and_(pointer:coarse)]:before:left-1/2 [@media(hover:none)_and_(pointer:coarse)]:before:-translate-x-1/2 [@media(hover:none)_and_(pointer:coarse)]:before:-translate-y-1/2 [@media(hover:none)_and_(pointer:coarse)]:before:content-['']",
          className,
        )}
        {...props}
      >
        <BaseCheckbox.Indicator className="text-on-primary-container flex items-center justify-center">
          <svg width="10" height="8" viewBox="0 0 10 8" fill="none">
            <path d="M1 4l3 3 5-6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" />
          </svg>
        </BaseCheckbox.Indicator>
      </BaseCheckbox.Root>
      {label && <span>{label}</span>}
    </label>
  );
}
