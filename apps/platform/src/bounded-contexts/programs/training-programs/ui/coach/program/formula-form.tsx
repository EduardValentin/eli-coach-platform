import {
  SheetDialogActions,
  SheetDialogBody,
  SheetDialogFooter,
  SheetDialogHeader,
} from "~/shared/design-system/layout";
import { cn, WIDGET_TITLE_CLASS } from "~/shared/design-system/lib";
import {
  Alert,
  Button,
  FieldLayout,
  InlineProblem,
  Input,
} from "~/shared/design-system/primitives";
import { useEffect, useId, type FormEvent, type RefObject } from "react";
import {
  useForm,
  useWatch,
  type FieldError,
  type UseFormRegisterReturn,
} from "react-hook-form";

import type {
  OwnFormulaRequest,
  OwnFormulaView,
} from "~/bounded-contexts/programs/training-programs/public/own-formulas";
import {
  MAX_OWN_FORMULA_NAME_LENGTH,
  OWN_FORMULA_NUMBER_KEYS,
  OWN_FORMULA_NUMBER_LIMIT,
  OwnFormulaRules,
  type OwnFormulaDraftProblems,
  type OwnFormulaNumberProblem,
  type OwnFormulaNumbers,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { formatCalories } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/nutrition-wording";

import {
  formatFormulaNumber,
  isRefusedRestingRate,
  parseFormulaNumber,
  refusedRestingRateReason,
} from "./formula-numbers";
import { ROW_CLASS, ROW_LABEL_CLASS } from "./target-row";
import { UnknownFigure } from "./unknown-figure";

type NumberKey = keyof OwnFormulaNumbers;

type FormulaEntries = Record<"name" | NumberKey, string>;

type NameProblem = NonNullable<OwnFormulaDraftProblems["name"]>;

type FormulaFormProps = {
  title: "New formula" | "Edit formula";
  submitLabel: "Save and use" | "Save";
  initial: OwnFormulaView | null;
  client: { name: string };
  nameRef: RefObject<HTMLInputElement | null>;
  previewOf: (numbers: OwnFormulaNumbers) => number | null;
  refusal: "for-this-client" | "none";
  save: (draft: OwnFormulaRequest) => void;
  pending: boolean;
  /** What the server refused in the last save. */
  problems: OwnFormulaDraftProblems;
  failure: "none" | "failed" | "not-found";
  onCancel: () => void;
};

const LIMIT = OWN_FORMULA_NUMBER_LIMIT.toLocaleString("en-US");

const NAME_PROBLEMS: Record<NameProblem, string> = {
  missing: "Enter a name.",
  "too-long": `Use at most ${MAX_OWN_FORMULA_NAME_LENGTH} characters.`,
  taken: "You already have a formula with this name.",
};

const NUMBER_MISSING = "Enter a number.";
const NUMBER_PROBLEMS: Record<OwnFormulaNumberProblem, string> = {
  "out-of-range": `Use a number between -${LIMIT} and ${LIMIT}.`,
  "too-precise": "Use at most 2 decimals.",
};

const FAILURES: Record<FormulaFormProps["failure"], string | null> = {
  none: null,
  failed: "We couldn't save the formula. Try again in a moment.",
  "not-found": "This formula no longer exists.",
};

const NUMBER_LABELS: Record<NumberKey, string> = {
  weightMultiplier: "Weight (kg) ×",
  heightMultiplier: "Height (cm) ×",
  ageMultiplier: "Age (years) ×",
  constant: "Constant",
};

function entriesOf(formula: OwnFormulaView | null): FormulaEntries {
  const typed = (key: NumberKey) =>
    formula ? formatFormulaNumber(formula[key]) : "";

  return {
    name: formula?.name ?? "",
    weightMultiplier: typed("weightMultiplier"),
    heightMultiplier: typed("heightMultiplier"),
    ageMultiplier: typed("ageMultiplier"),
    constant: typed("constant"),
  };
}

function nameProblemIn(text: string): string | undefined {
  const problem = OwnFormulaRules.nameProblemOf(text.trim());

  return problem && NAME_PROBLEMS[problem];
}

function numberProblemIn(text: string): string | undefined {
  const value = parseFormulaNumber(text);
  if (value === null) return NUMBER_MISSING;
  const problem = OwnFormulaRules.numberProblemOf(value);

  return problem && NUMBER_PROBLEMS[problem];
}

/** null while any number is missing or not allowed. */
function numbersIn(entries: FormulaEntries): OwnFormulaNumbers | null {
  const allowed = (key: NumberKey) =>
    numberProblemIn(entries[key]) === undefined
      ? parseFormulaNumber(entries[key])
      : null;
  const weightMultiplier = allowed("weightMultiplier");
  const heightMultiplier = allowed("heightMultiplier");
  const ageMultiplier = allowed("ageMultiplier");
  const constant = allowed("constant");

  if (
    weightMultiplier === null ||
    heightMultiplier === null ||
    ageMultiplier === null ||
    constant === null
  ) {
    return null;
  }

  return { weightMultiplier, heightMultiplier, ageMultiplier, constant };
}

function NumberRow({
  label,
  error,
  readOnly,
  registration,
}: {
  label: string;
  error: FieldError | undefined;
  readOnly: boolean;
  registration: UseFormRegisterReturn;
}) {
  const id = useId();
  const problemId = `${id}-problem`;

  return (
    <div className={cn(ROW_CLASS, "last:border-b-0")}>
      <label className={ROW_LABEL_CLASS} htmlFor={id}>
        {label}
      </label>
      <Input
        {...registration}
        aria-describedby={error ? problemId : undefined}
        aria-invalid={error !== undefined}
        autoComplete="off"
        className="ml-auto w-28 text-right font-semibold tabular-nums"
        id={id}
        inputMode="text"
        readOnly={readOnly}
        type="text"
      />
      {error && (
        <div className="flex basis-full justify-end">
          <InlineProblem id={problemId}>{error.message}</InlineProblem>
        </div>
      )}
    </div>
  );
}

function ClientBand({
  clientName,
  kcal,
  reason,
  reasonId,
}: {
  clientName: string;
  kcal: number | null;
  reason: string | null;
  reasonId: string;
}) {
  return (
    <div
      className="rounded-control bg-surface-brand-soft px-4 py-3"
      role="status"
    >
      <div className="flex items-center justify-between gap-3 text-md text-text-primary">
        <span className="min-w-0 wrap-anywhere">{clientName}</span>
        <span className="shrink-0 font-semibold tabular-nums">
          {kcal === null ? <UnknownFigure /> : `${formatCalories(kcal)} kcal`}
        </span>
      </div>
      {reason && (
        <InlineProblem className="mt-1" id={reasonId}>
          {reason}
        </InlineProblem>
      )}
    </div>
  );
}

/** The header, body and footer of a formula's dialog; the dialog around them is the caller's. */
export function FormulaForm({
  title,
  submitLabel,
  initial,
  client,
  nameRef,
  previewOf,
  refusal,
  save,
  pending,
  problems,
  failure,
  onCancel,
}: FormulaFormProps) {
  const id = useId();
  const headingId = `${id}-heading`;
  const reasonId = `${id}-reason`;
  const {
    control,
    formState: { errors },
    handleSubmit,
    register,
    setError,
  } = useForm<FormulaEntries>({ defaultValues: entriesOf(initial) });

  const numbers = numbersIn(useWatch({ control }) as FormulaEntries);
  const kcal = numbers && previewOf(numbers);
  const reason =
    refusal === "for-this-client" && isRefusedRestingRate(kcal)
      ? refusedRestingRateReason(kcal, client.name)
      : null;
  const blocked = pending || reason !== null;
  const failureText = FAILURES[failure];

  useEffect(() => {
    const refused: [keyof FormulaEntries, string][] = [];
    if (problems.name) refused.push(["name", NAME_PROBLEMS[problems.name]]);
    for (const key of OWN_FORMULA_NUMBER_KEYS) {
      const problem = problems[key];
      if (problem) refused.push([key, NUMBER_PROBLEMS[problem]]);
    }

    refused.forEach(([field, message], index) =>
      setError(field, { message }, { shouldFocus: index === 0 }),
    );
  }, [problems, setError]);

  const saveEntries = handleSubmit((entries) => {
    const valid = numbersIn(entries);
    if (valid) save({ name: entries.name.trim(), ...valid });
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!blocked) void saveEntries(event);
  }

  const { ref: registerName, ...nameRegistration } = register("name", {
    validate: nameProblemIn,
  });

  return (
    <form className="flex min-h-0 flex-1 flex-col" noValidate onSubmit={submit}>
      <SheetDialogHeader title={title} />
      <SheetDialogBody endSpace="none">
        <FieldLayout error={errors.name?.message} label="Formula name">
          {(controlAttributes) => (
            <Input
              {...controlAttributes}
              {...nameRegistration}
              autoComplete="off"
              readOnly={pending}
              ref={(input) => {
                registerName(input);
                nameRef.current = input;
              }}
              type="text"
            />
          )}
        </FieldLayout>
        <h3 className={cn(WIDGET_TITLE_CLASS, "mt-6 mb-1")} id={headingId}>
          Resting rate
        </h3>
        <fieldset aria-labelledby={headingId} className="min-w-0">
          {OWN_FORMULA_NUMBER_KEYS.map((key) => (
            <NumberRow
              error={errors[key]}
              key={key}
              label={NUMBER_LABELS[key]}
              readOnly={pending}
              registration={register(key, { validate: numberProblemIn })}
            />
          ))}
        </fieldset>
      </SheetDialogBody>
      <SheetDialogFooter>
        <ClientBand
          clientName={client.name}
          kcal={kcal}
          reason={reason}
          reasonId={reasonId}
        />
        {failureText && <Alert className="mt-4">{failureText}</Alert>}
        <div className="mt-4">
          <SheetDialogActions>
            <Button
              // Disabling the pressed button would drop keyboard focus out of the dialog.
              aria-busy={pending || undefined}
              aria-describedby={reason ? reasonId : undefined}
              aria-disabled={blocked || undefined}
              size="sm"
              type="submit"
              variant="primary"
              width="full-below-sm"
            >
              {pending ? "Saving…" : submitLabel}
            </Button>
            <Button
              disabled={pending}
              onClick={onCancel}
              size="sm"
              type="button"
              variant="outline"
              width="full-below-sm"
            >
              Cancel
            </Button>
          </SheetDialogActions>
        </div>
      </SheetDialogFooter>
    </form>
  );
}
