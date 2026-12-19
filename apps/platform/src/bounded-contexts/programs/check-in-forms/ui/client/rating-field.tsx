import { describedByOf } from "~/shared/design-system/lib";
import {
  ChoiceGroup,
  ChoiceOption,
  FieldError,
  FieldHint,
  Legend,
  RequiredMark,
} from "~/shared/design-system/primitives";
import { useId, type ReactNode } from "react";
import {
  useController,
  type Control,
  type FieldPath,
  type FieldValues,
  type Validate,
} from "react-hook-form";

type ChoiceOptionEntry = { value: string; label: string };

type ChoiceAnswerProps<TValues extends FieldValues> = {
  control: Control<TValues>;
  name: FieldPath<TValues>;
  question: string;
  validate: Validate<string, TValues>;
};

type RatingFieldProps<TValues extends FieldValues> =
  ChoiceAnswerProps<TValues> & { ends: { start: string; end: string } };

type YesNoFieldProps<TValues extends FieldValues> =
  ChoiceAnswerProps<TValues> & { labels: { yes: string; no: string } };

type ChoiceFieldsetProps<TValues extends FieldValues> =
  ChoiceAnswerProps<TValues> & {
    options: readonly ChoiceOptionEntry[];
    ends?: { start: string; end: string };
  };

const RATING_OPTIONS: readonly ChoiceOptionEntry[] = [
  "1",
  "2",
  "3",
  "4",
  "5",
].map((value) => ({ value, label: value }));

export const YES = "yes";
export const NO = "no";

function ChoiceFieldset<TValues extends FieldValues>({
  control,
  ends,
  name,
  options,
  question,
  validate,
}: ChoiceFieldsetProps<TValues>): ReactNode {
  const id = useId();
  const { field, fieldState } = useController({
    control,
    name,
    rules: { validate },
  });
  const error = fieldState.error?.message;
  const ids = {
    legend: `${id}-legend`,
    start: `${id}-start`,
    end: `${id}-end`,
    message: `${id}-message`,
  };

  return (
    <div className="grid gap-2">
      <fieldset
        aria-describedby={describedByOf(
          ends ? ids.start : undefined,
          ends ? ids.end : undefined,
          error ? ids.message : undefined,
        )}
      >
        <Legend id={ids.legend}>
          <span>
            {question}
            <RequiredMark />
          </span>
        </Legend>
        <ChoiceGroup
          aria-invalid={error !== undefined}
          aria-labelledby={ids.legend}
          className="mt-2"
          onValueChange={field.onChange}
          required
          value={field.value}
        >
          {options.map((option, index) => (
            <ChoiceOption
              key={option.value}
              onBlur={field.onBlur}
              ref={index === 0 ? field.ref : undefined}
              value={option.value}
            >
              {option.label}
            </ChoiceOption>
          ))}
        </ChoiceGroup>
        {ends && (
          <div className="mt-1 flex justify-between gap-4">
            <FieldHint id={ids.start}>{ends.start}</FieldHint>
            <FieldHint id={ids.end}>{ends.end}</FieldHint>
          </div>
        )}
      </fieldset>
      <FieldError id={ids.message} message={error} />
    </div>
  );
}

export function RatingField<TValues extends FieldValues>(
  props: RatingFieldProps<TValues>,
) {
  return <ChoiceFieldset {...props} options={RATING_OPTIONS} />;
}

export function YesNoField<TValues extends FieldValues>({
  labels,
  ...props
}: YesNoFieldProps<TValues>) {
  return (
    <ChoiceFieldset
      {...props}
      options={[
        { value: YES, label: labels.yes },
        { value: NO, label: labels.no },
      ]}
    />
  );
}
