import { Radio as BaseRadio } from "@base-ui/react/radio";
import { RadioGroup as BaseRadioGroup } from "@base-ui/react/radio-group";
import type { ComponentProps } from "react";
import { cn } from "../cn";

type GroupProps<Value extends string> = Omit<
  ComponentProps<typeof BaseRadioGroup>,
  "className" | "value" | "defaultValue" | "onValueChange"
> & {
  value?: Value;
  defaultValue?: Value;
  onValueChange?: (value: Value) => void;
  className?: string;
};

export function RadioGroup<Value extends string = string>({ className, onValueChange, ...props }: GroupProps<Value>) {
  return <BaseRadioGroup<Value> {...props} onValueChange={(next) => onValueChange?.(next)} className={cn(className)} />;
}

type RadioProps = Omit<ComponentProps<typeof BaseRadio.Root>, "className"> & {
  className?: string | ((state: { checked: boolean }) => string);
};

export function Radio({ className, ...props }: RadioProps) {
  return (
    <BaseRadio.Root
      {...props}
      className={(state) =>
        cn(
          "inline-block cursor-pointer text-center outline-none select-none",
          "data-disabled:cursor-not-allowed",
          typeof className === "function" ? className({ checked: state.checked }) : className,
        )
      }
    />
  );
}
