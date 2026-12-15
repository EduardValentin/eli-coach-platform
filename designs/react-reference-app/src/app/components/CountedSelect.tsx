import { Badge } from "./ui/badge";
import { cn } from "./ui/utils";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";

export function CountedSelect<Value extends string>({
  label,
  value,
  options,
  labels,
  counts,
  onChoose,
  parity,
  countParity,
  width = "fluid",
}: {
  label: string;
  value: Value;
  options: readonly Value[];
  labels: Record<Value, string>;
  counts: Record<Value, number>;
  onChoose: (value: Value) => void;
  parity?: string;
  countParity?: (option: Value) => string;
  width?: "fluid" | "fixed";
}) {
  return (
    <Select value={value} onValueChange={(chosen) => onChoose(chosen as Value)}>
      <SelectTrigger
        aria-label={label}
        className={cn("w-full", { "sm:w-56": width === "fixed" })}
        data-parity={parity}
      >
        <SelectValue>{labels[value]}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option} value={option}>
            <span className="flex items-center gap-2">
              {labels[option]} <Badge tone="count" data-parity={countParity?.(option)}>
                {counts[option]}
              </Badge>
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
