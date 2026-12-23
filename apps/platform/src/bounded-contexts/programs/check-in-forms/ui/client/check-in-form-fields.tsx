import { cn } from "~/shared/design-system/lib";
import {
  Button,
  FieldLayout,
  Input,
  Textarea,
} from "~/shared/design-system/primitives";
import { useEffect, useRef, useState } from "react";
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
import type { AttachmentsProblem } from "~/bounded-contexts/programs/check-in-forms/public/check-in-form-attachments";

import { CHECK_IN_FORM_COPY } from "./check-in-form-copy";
import {
  addedAttachmentIdsOf,
  hasGonePage,
  holdingSendIn,
  type LogPage,
  type LogPageList,
} from "./log-pages/log-page-list";
import {
  LogPagesField,
  type LogPagesFieldHandle,
} from "./log-pages/log-pages-field";
import type { LogPages } from "./log-pages/use-log-pages";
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
  keptAnswers: CheckInFormDraft | null;
  onChange: (draft: CheckInFormDraft) => void;
  onSend: (draft: CheckInFormDraft, attachmentIds: readonly string[]) => void;
  problems: readonly CheckInFormProblem[];
  sending: boolean;
  logPages: LogPages;
  /** A save, an upload or a send was refused, so no file can be added. */
  formClosed: boolean;
  attachmentsProblem: AttachmentsProblem | null;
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

function draftOf(values: Partial<CheckInFormValues>): CheckInFormDraft {
  return {
    overallFeeling: numberOf(values.overallFeeling ?? ""),
    energy: numberOf(values.energy ?? ""),
    sleep: numberOf(values.sleep ?? ""),
    sessionsDone: numberOf(values.sessionsDone ?? ""),
    wentWell: values.wentWell ?? "",
    wasHard: values.wasHard ?? "",
    pain: painOf(values.pain ?? ""),
    painWhere: values.painWhere ?? "",
    painWhen: values.painWhen ?? "",
    nutritionEase: numberOf(values.nutritionEase ?? ""),
    nutritionComment: values.nutritionComment ?? "",
    anythingElse: values.anythingElse ?? "",
  };
}

function textOf(number: number | null): string {
  return number === null ? "" : String(number);
}

function painChoiceOf(answers: CheckInFormDraft): string {
  if (answers.pain === true) return YES;

  return answers.pain === false ? NO : "";
}

function valuesOf(answers: CheckInFormDraft): CheckInFormValues {
  return {
    overallFeeling: textOf(answers.overallFeeling),
    energy: textOf(answers.energy),
    sleep: textOf(answers.sleep),
    sessionsDone: textOf(answers.sessionsDone),
    wentWell: answers.wentWell,
    wasHard: answers.wasHard,
    pain: painChoiceOf(answers),
    painWhere: answers.painWhere,
    painWhen: answers.painWhen,
    nutritionEase: textOf(answers.nutritionEase),
    nutritionComment: answers.nutritionComment,
    anythingElse: answers.anythingElse,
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

function heldBackProblemOf(holding: readonly LogPage[]): string | null {
  const removing = holding.find((page) => page.state === "removing");
  if (removing) {
    return CHECK_IN_FORM_COPY.logPages.stillRemoving(removing.name);
  }
  const [first] = holding;

  return first
    ? CHECK_IN_FORM_COPY.logPages.heldBack(first.name, holding.length - 1)
    : null;
}

function sendProblemOf(
  attachmentsProblem: AttachmentsProblem | null,
  list: LogPageList,
): string | null {
  if (!attachmentsProblem) return null;
  if (attachmentsProblem.reason === "gone" && !hasGonePage(list)) return null;

  return CHECK_IN_FORM_COPY.logPages.sendProblems[attachmentsProblem.reason];
}

function logPagesProblemOf(part: {
  sendHeldBack: boolean;
  holding: readonly LogPage[];
  attachmentsProblem: AttachmentsProblem | null;
  list: LogPageList;
}): string | null {
  const heldBack = part.sendHeldBack ? heldBackProblemOf(part.holding) : null;

  return heldBack ?? sendProblemOf(part.attachmentsProblem, part.list);
}

export function CheckInFormFields({
  attachmentsProblem,
  formClosed,
  keptAnswers,
  logPages,
  onChange,
  onSend,
  problems,
  sending,
}: CheckInFormFieldsProps) {
  const form = useForm<CheckInFormValues>({
    defaultValues: keptAnswers ? valuesOf(keptAnswers) : EMPTY_VALUES,
    shouldFocusError: false,
    shouldUnregister: true,
  });
  const { control, register, resetField, setError, setFocus, watch } = form;
  const errors = form.formState.errors;
  const painIsYes = form.watch("pain") === YES;
  const logPagesField = useRef<LogPagesFieldHandle>(null);
  const [sendHeldBack, setSendHeldBack] = useState(false);
  const { list, markGone } = logPages;
  const holding = holdingSendIn(list);

  if (sendHeldBack && holding.length === 0) setSendHeldBack(false);

  useEffect(() => {
    const subscription = watch((values, { name }) => {
      // A follow-up shown again starts from its default, so a kept answer would come back on screen though it is no longer kept.
      if (name === "pain" && values.pain !== YES) {
        resetField("painWhere", { defaultValue: "" });
        resetField("painWhen", { defaultValue: "" });
      }
      onChange(draftOf(values));
    });

    return () => subscription.unsubscribe();
  }, [onChange, resetField, watch]);

  useEffect(() => {
    for (const problem of problems) {
      setError(problem.field, { message: problem.message, type: "server" });
    }
    const first = firstOf(problems.map((problem) => problem.field));
    if (first) setFocus(first);
  }, [problems, setError, setFocus]);

  useEffect(() => {
    if (!attachmentsProblem) return;

    if (attachmentsProblem.reason === "gone") {
      markGone(attachmentsProblem.attachmentIds);
    }
    if (problems.length === 0) logPagesField.current?.focusProblem();
  }, [attachmentsProblem, markGone, problems]);

  const sendAnswers = form.handleSubmit(
    (values) => {
      if (holding.length > 0) {
        setSendHeldBack(true);
        logPagesField.current?.focusProblem();
        return;
      }
      setSendHeldBack(false);
      onSend(draftOf(values), addedAttachmentIdsOf(list));
    },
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
      <LogPagesField
        closed={formClosed}
        disabled={sending}
        logPages={logPages}
        problem={logPagesProblemOf({
          sendHeldBack,
          holding,
          attachmentsProblem,
          list,
        })}
        ref={logPagesField}
      />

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
