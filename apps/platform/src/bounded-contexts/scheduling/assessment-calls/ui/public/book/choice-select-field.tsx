import {
  FieldError,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/shared/design-system/primitives";
import { cn } from "~/shared/design-system/lib";
import { RECORDING_BLOCK } from "~/shared/visitor-analytics/recording-marks";

type ChoiceOption = {
  readonly label: string;
  readonly value: string;
};

type ChoiceSelectFieldProps = {
  autoComplete?: string;
  error: string | undefined;
  id: string;
  label: string;
  onValueChange: (value: string) => void;
  options: readonly ChoiceOption[];
  placeholder: string;
  value: string;
};

export function ChoiceSelectField(props: ChoiceSelectFieldProps) {
  const {
    autoComplete,
    error,
    id,
    label,
    onValueChange,
    options,
    placeholder,
    value,
  } = props;
  const labelId = `${id}-label`;
  const errorId = `${id}-error`;

  return (
    <div className={cn(RECORDING_BLOCK, "space-y-2")}>
      <Label
        className="font-medium text-text-label"
        htmlFor={id}
        id={labelId}
        required
      >
        {label}
      </Label>
      <Select
        autoComplete={autoComplete}
        onValueChange={onValueChange}
        value={value}
      >
        <SelectTrigger
          aria-describedby={error ? errorId : undefined}
          aria-invalid={error ? true : undefined}
          aria-labelledby={labelId}
          id={id}
        >
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent className={RECORDING_BLOCK}>
          {options.map((option) => (
            <SelectItem
              key={option.value}
              textValue={option.label}
              value={option.value}
            >
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <FieldError id={errorId} message={error} />
    </div>
  );
}
