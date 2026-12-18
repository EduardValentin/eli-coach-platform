import { cn } from "~/shared/design-system/lib";
import {
  Button,
  FieldLayout,
  Input,
  Textarea,
} from "~/shared/design-system/primitives";
import { useEffect } from "react";
import {
  useForm,
  type FieldErrors,
  type UseFormRegisterReturn,
  type Validate,
} from "react-hook-form";

import {
  CHECK_IN_FORM_FIELDS,
  CheckInFormAnswers,
  type CheckInFormDraft,
  type CheckInFormField,
  type CheckInFormProblem,
} from "~/bounded-contexts/programs/check-in-forms/public/check-in-form-answers";

import { CHECK_IN_FORM_COPY } from "./check-in-form-copy";
import { NO, RatingField, YES, YesNoField } from "./rating-field";

type CheckInFormValues = {
  overallFeeling: string;
  energy: string;
  sleep: string;
  sessionsDone: string;
  wentWell: string;
  wasHard: string;
  pain: string;
  painWhere?: string;
  painWhen?: string;
  nutritionEase: string;
  nutritionComment: string;
  anythingElse: string;
};

type CheckInFormFieldsProps = {
  onSend: (draft: CheckInFormDraft) => void;
  problems: readonly CheckInFormProblem[];
  sending: boolean;
};

type TextAnswerProps = {
  error: string | undefined;
  label: string;
  look: "roomy" | "compact";
  registration: UseFormRegisterReturn;
  requirement: "required" | "optional";
};

type TextField = Extract<
  CheckInFormField,
  | "wentWell"
  | "wasHard"
  | "painWhere"
  | "painWhen"
  | "nutritionComment"
  | "anythingElse"
>;

const REQUIRED_ROOMY = { look: "roomy", requirement: "required" } as const;
const REQUIRED_COMPACT = { look: "compact", requirement: "required" } as const;
const OPTIONAL_ROOMY = { look: "roomy", requirement: "optional" } as const;

const EMPTY_VALUES: CheckInFormValues = {
  overallFeeling: "",
  energy: "",
  sleep: "",
  sessionsDone: "",
  wentWell: "",
  wasHard: "",
  pain: "",
  nutritionEase: "",
  nutritionComment: "",
  anythingElse: "",
};

function numberOf(text: string): number | null {
  const trimmed = text.trim();

  return trimmed === "" ? null : Number(trimmed);
}

function painOf(choice: string): boolean | null {
  if (choice === YES) return true;

  return choice === NO ? false : null;
}

function draftOf(values: CheckInFormValues): CheckInFormDraft {
  return {
    overallFeeling: numberOf(values.overallFeeling),
    energy: numberOf(values.energy),
    sleep: numberOf(values.sleep),
    sessionsDone: numberOf(values.sessionsDone),
    wentWell: values.wentWell,
    wasHard: values.wasHard,
    pain: painOf(values.pain),
    painWhere: values.painWhere ?? "",
    painWhen: values.painWhen ?? "",
    nutritionEase: numberOf(values.nutritionEase),
    nutritionComment: values.nutritionComment,
    anythingElse: values.anythingElse,
  };
}

function ruleOf(
  field: CheckInFormField,
): Validate<string | undefined, CheckInFormValues> {
  return (_value, values) =>
    CheckInFormAnswers.problemOf(field, draftOf(values)) ?? true;
}

function TextAnswer({
  error,
  label,
  look,
  registration,
  requirement,
}: TextAnswerProps) {
  const required = requirement === "required";

  return (
    <FieldLayout error={error} label={label} required={required}>
      {(controlAttributes) => (
        <Textarea
          {...controlAttributes}
          className={cn({ "min-h-28": look === "roomy" })}
          required={required}
          {...registration}
        />
      )}
    </FieldLayout>
  );
}

function firstOf(
  problemFields: readonly CheckInFormField[],
): CheckInFormField | undefined {
  return CHECK_IN_FORM_FIELDS.find((field) => problemFields.includes(field));
}

export function CheckInFormFields({
  onSend,
  problems,
  sending,
}: CheckInFormFieldsProps) {
  const form = useForm<CheckInFormValues>({
    defaultValues: EMPTY_VALUES,
    shouldFocusError: false,
    shouldUnregister: true,
  });
  const { control, register, setError, setFocus } = form;
  const errors = form.formState.errors;
  const painIsYes = form.watch("pain") === YES;

  useEffect(() => {
    for (const problem of problems) {
      setError(problem.field, { message: problem.message, type: "server" });
    }
    const first = firstOf(problems.map((problem) => problem.field));
    if (first) setFocus(first);
  }, [problems, setError, setFocus]);

  const sendAnswers = form.handleSubmit(
    (values) => onSend(draftOf(values)),
    (refused: FieldErrors<CheckInFormValues>) => {
      const first = firstOf(
        CHECK_IN_FORM_FIELDS.filter((field) => refused[field] !== undefined),
      );
      if (first) setFocus(first);
    },
  );

  const textAnswer = (
    field: TextField,
    options: Pick<TextAnswerProps, "look" | "requirement">,
  ) => (
    <TextAnswer
      error={errors[field]?.message}
      label={CHECK_IN_FORM_COPY[field]}
      registration={register(field, { validate: ruleOf(field) })}
      {...options}
    />
  );

  return (
    <form
      aria-label={CHECK_IN_FORM_COPY.title}
      className="grid gap-6"
      method="post"
      noValidate
      onSubmit={(event) => {
        if (sending) {
          event.preventDefault();
          return;
        }
        void sendAnswers(event);
      }}
    >
      <RatingField
        control={control}
        ends={CHECK_IN_FORM_COPY.overallFeeling.ends}
        name="overallFeeling"
        question={CHECK_IN_FORM_COPY.overallFeeling.question}
        validate={ruleOf("overallFeeling")}
      />
      <RatingField
        control={control}
        ends={CHECK_IN_FORM_COPY.energy.ends}
        name="energy"
        question={CHECK_IN_FORM_COPY.energy.question}
        validate={ruleOf("energy")}
      />
      <RatingField
        control={control}
        ends={CHECK_IN_FORM_COPY.sleep.ends}
        name="sleep"
        question={CHECK_IN_FORM_COPY.sleep.question}
        validate={ruleOf("sleep")}
      />
      <FieldLayout
        error={errors.sessionsDone?.message}
        hint={CHECK_IN_FORM_COPY.sessionsDone.hint}
        label={CHECK_IN_FORM_COPY.sessionsDone.question}
        required
      >
        {(controlAttributes) => (
          <Input
            {...controlAttributes}
            inputMode="numeric"
            required
            type="number"
            {...register("sessionsDone", {
              validate: ruleOf("sessionsDone"),
            })}
          />
        )}
      </FieldLayout>
      {textAnswer("wentWell", REQUIRED_ROOMY)}
      {textAnswer("wasHard", REQUIRED_ROOMY)}
      <YesNoField
        control={control}
        labels={CHECK_IN_FORM_COPY.pain}
        name="pain"
        question={CHECK_IN_FORM_COPY.pain.question}
        validate={ruleOf("pain")}
      />
      {painIsYes && (
        <>
          {textAnswer("painWhere", REQUIRED_COMPACT)}
          {textAnswer("painWhen", REQUIRED_COMPACT)}
        </>
      )}
      <RatingField
        control={control}
        ends={CHECK_IN_FORM_COPY.nutritionEase.ends}
        name="nutritionEase"
        question={CHECK_IN_FORM_COPY.nutritionEase.question}
        validate={ruleOf("nutritionEase")}
      />
      {textAnswer("nutritionComment", OPTIONAL_ROOMY)}
      {textAnswer("anythingElse", OPTIONAL_ROOMY)}

      <div className="mt-2">
        <Button
          aria-disabled={sending || undefined}
          size="md"
          type="submit"
          variant="primary"
          width="full-below-sm"
        >
          {sending ? CHECK_IN_FORM_COPY.sending : CHECK_IN_FORM_COPY.send}
        </Button>
        <p className="mt-6 text-xs text-text-secondary">
          {CHECK_IN_FORM_COPY.footnote}
        </p>
      </div>
    </form>
  );
}
