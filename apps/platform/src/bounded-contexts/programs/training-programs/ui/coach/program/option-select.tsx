import { cn } from "~/shared/design-system/lib";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/shared/design-system/primitives";
import type { Ref } from "react";

export type Option<Value extends string | number> = {
  value: Value;
  label: string;
};

type OptionSelectProps<Value extends string | number> = {
  options: readonly Option<Value>[];
  value: Value | null;
  onChange: (value: Value) => void;
  onOpen?: () => void;
  id?: string;
  label?: string;
  labelledBy?: string;
  describedBy?: string;
  placeholder?: string;
  disabled?: boolean;
  invalid?: true;
  emphasis?: "default" | "strong";
  listHeight?: "default" | "short";
  triggerRef?: Ref<HTMLButtonElement>;
};

export function OptionSelect<Value extends string | number>({
  options,
  value,
  onChange,
  onOpen,
  id,
  label,
  labelledBy,
  describedBy,
  placeholder,
  disabled,
  invalid,
  emphasis = "default",
  listHeight = "default",
  triggerRef,
}: OptionSelectProps<Value>) {
  function choose(next: string) {
    const option = options.find(
      (candidate) => String(candidate.value) === next,
    );
    if (option) onChange(option.value);
  }

  return (
    <Select
      disabled={disabled}
      onOpenChange={(open) => {
        if (open) onOpen?.();
      }}
      onValueChange={choose}
      value={value === null ? "" : String(value)}
    >
      <SelectTrigger
        aria-describedby={describedBy}
        aria-invalid={invalid}
        aria-label={label}
        aria-labelledby={labelledBy}
        className={cn({ "font-semibold tabular-nums": emphasis === "strong" })}
        id={id}
        ref={triggerRef}
      >
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent
        className={cn({
          "tabular-nums": emphasis === "strong",
          "max-h-[min(20rem,var(--radix-select-content-available-height))]":
            listHeight === "short",
        })}
      >
        {options.map((option) => (
          <SelectItem key={option.value} value={String(option.value)}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
