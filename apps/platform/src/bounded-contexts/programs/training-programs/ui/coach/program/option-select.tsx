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
  id?: string;
  label?: string;
  labelledBy?: string;
  describedBy?: string;
  placeholder?: string;
  disabled?: boolean;
  triggerRef?: Ref<HTMLButtonElement>;
};

export function OptionSelect<Value extends string | number>({
  options,
  value,
  onChange,
  id,
  label,
  labelledBy,
  describedBy,
  placeholder,
  disabled,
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
      onValueChange={choose}
      value={value === null ? "" : String(value)}
    >
      <SelectTrigger
        aria-describedby={describedBy}
        aria-label={label}
        aria-labelledby={labelledBy}
        id={id}
        ref={triggerRef}
      >
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={String(option.value)}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
