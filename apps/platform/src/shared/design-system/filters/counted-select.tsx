import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../primitives/select";

type TriggerWidth = "fluid" | "fixed";

const TRIGGER_WIDTH_CLASSES: Record<TriggerWidth, string> = {
  fluid: "",
  fixed: "w-full sm:w-56",
};

type CountedSelectProps<Value extends string> = {
  counts: Readonly<Record<Value, number>>;
  label: string;
  labels: Readonly<Record<Value, string>>;
  onChoose: (value: Value) => void;
  options: readonly Value[];
  value: Value;
  width?: TriggerWidth;
};

export function CountedSelect<Value extends string>({
  counts,
  label,
  labels,
  onChoose,
  options,
  value,
  width = "fluid",
}: CountedSelectProps<Value>) {
  const choose = (chosen: string) => {
    const option = options.find((candidate) => candidate === chosen);

    if (option !== undefined) {
      onChoose(option);
    }
  };

  return (
    <Select onValueChange={choose} value={value}>
      <SelectTrigger
        aria-label={label}
        className={TRIGGER_WIDTH_CLASSES[width]}
      >
        <SelectValue>{labels[value]}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem count={counts[option]} key={option} value={option}>
            {labels[option]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
