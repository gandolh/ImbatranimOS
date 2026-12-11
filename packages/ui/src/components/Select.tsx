import { Select as BaseSelect } from "@base-ui/react/select";
import type { ComponentProps } from "react";
import { cn } from "../cn";

type SelectRootProps = ComponentProps<typeof BaseSelect.Root>;

type SelectOption = {
  value: string;
  label: string;
};

type SelectProps = Omit<SelectRootProps, "className"> & {
  label?: string;
  placeholder?: string;
  options: SelectOption[];
  className?: string;
  "aria-label"?: string;
  title?: string;
};

export function Select({
  label,
  placeholder = "Select…",
  options,
  className,
  "aria-label": ariaLabel,
  title,
  ...props
}: SelectProps) {
  return (
    <BaseSelect.Root {...props}>
      <div className="flex flex-col gap-1">
        {label && (
          <BaseSelect.Label className="font-ui text-on-surface-variant text-label font-semibold">
            {label}
          </BaseSelect.Label>
        )}
        <BaseSelect.Trigger
          aria-label={ariaLabel}
          title={title}
          className={cn(
            "border-outline-variant bg-surface-container-low rounded-control flex w-full items-center justify-between border px-2.5 py-1.5",
            "font-ui text-on-surface text-control",
            "hover:bg-surface-container-high cursor-pointer outline-none motion-safe:transition-colors",
            "focus-visible:ring-primary focus-visible:ring-2 focus-visible:ring-inset",
            "data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50",
            "[@media(hover:none)_and_(pointer:coarse)]:min-h-target",
            className,
          )}
        >
          <BaseSelect.Value placeholder={placeholder}>
            {(value: unknown) => options.find((option) => option.value === String(value))?.label ?? placeholder}
          </BaseSelect.Value>
          <BaseSelect.Icon className="text-on-surface-variant ml-2">▾</BaseSelect.Icon>
        </BaseSelect.Trigger>

        <BaseSelect.Portal>
          <BaseSelect.Positioner sideOffset={1} className="z-select">
            <BaseSelect.Popup
              className={cn(
                "border-outline-variant bg-surface-container-low rounded-menu min-w-[104px] border",
                "shadow-(--k-shadow-popup)",
                "px-(--k-list-inset) py-0.5 outline-none",
              )}
            >
              <BaseSelect.List>
                {options.map((opt) => (
                  <BaseSelect.Item
                    key={opt.value}
                    value={opt.value}
                    className={cn(
                      "rounded-item flex cursor-pointer items-center px-2 py-1",
                      "font-ui text-on-surface text-control",
                      "outline-none",
                      "data-[highlighted]:bg-primary-container data-[highlighted]:text-on-primary-container",
                      "data-[selected]:bg-primary-container data-[selected]:text-on-primary-container",
                    )}
                  >
                    <BaseSelect.ItemText>{opt.label}</BaseSelect.ItemText>
                  </BaseSelect.Item>
                ))}
              </BaseSelect.List>
            </BaseSelect.Popup>
          </BaseSelect.Positioner>
        </BaseSelect.Portal>
      </div>
    </BaseSelect.Root>
  );
}
