import { cn } from "~/shared/design-system/lib";
import { Reading } from "~/shared/design-system/portal";
import { cardVariants } from "~/shared/design-system/primitives";
import type { ReactNode } from "react";

import type {
  SentCheckInFormFileView,
  SentCheckInFormView,
} from "~/bounded-contexts/programs/check-in-forms/public/own-sent-check-in-forms";

import { SENT_FORM_COPY } from "./sent-form-copy";
import { SentFormFiles } from "./sent-form-files";
import { type SentFormLayout, SentFormSection } from "./sent-form-section";

type SentAnswers = SentCheckInFormView["answers"];

type RatingField = keyof typeof COPY.ratings;

type SentFormContentProps = SentFormLayout & {
  form: SentCheckInFormView;
  wording: { feelingsTitle: string; photosPrivacy: string };
  ratingsClassName: string;
  lead?: ReactNode;
  fileAction?: (file: SentCheckInFormFileView) => ReactNode;
};

const COPY = SENT_FORM_COPY;

const RATING_FIELDS: readonly RatingField[] = [
  "overallFeeling",
  "energy",
  "sleep",
  "nutritionEase",
];

function TextAnswer({ label, value }: { label: string; value: string }) {
  return (
    <Reading
      as="dl-item"
      label={label}
      value={<span className="whitespace-pre-line wrap-anywhere">{value}</span>}
    />
  );
}

export function OptionalAnswer({
  label,
  value,
}: {
  label: string;
  value: string | null;
}) {
  if (value) return <TextAnswer label={label} value={value} />;

  return (
    <Reading
      as="dl-item"
      label={label}
      value={
        <span className="italic text-text-secondary">{COPY.notAnswered}</span>
      }
    />
  );
}

function Ratings({
  answers,
  className,
  title,
  ...layout
}: SentFormLayout & {
  answers: SentAnswers;
  className: string;
  title: string;
}) {
  return (
    <SentFormSection {...layout} title={title}>
      {() => (
        <dl className={className}>
          {RATING_FIELDS.map((field) => (
            <Reading
              key={field}
              as="dl-item"
              className={cardVariants({ variant: "inset" })}
              label={COPY.ratings[field]}
              size="md"
              unit={COPY.outOfFive}
              value={answers[field]}
            />
          ))}
        </dl>
      )}
    </SentFormSection>
  );
}

function Training({
  answers,
  ...layout
}: SentFormLayout & { answers: SentAnswers }) {
  return (
    <SentFormSection {...layout} title={COPY.sections.training}>
      {() => (
        <dl className="space-y-4">
          <TextAnswer
            label={COPY.questions.sessionsDone}
            value={String(answers.sessionsDone)}
          />
          <TextAnswer
            label={COPY.questions.wentWell}
            value={answers.wentWell}
          />
          <TextAnswer label={COPY.questions.wasHard} value={answers.wasHard} />
          <TextAnswer
            label={COPY.questions.pain}
            value={answers.pain ? COPY.pain.yes : COPY.pain.no}
          />
          {answers.pain && (
            <>
              <OptionalAnswer
                label={COPY.questions.painWhere}
                value={answers.painWhere}
              />
              <OptionalAnswer
                label={COPY.questions.painWhen}
                value={answers.painWhen}
              />
            </>
          )}
        </dl>
      )}
    </SentFormSection>
  );
}

function NutritionAndNotes({
  answers,
  ...layout
}: SentFormLayout & { answers: SentAnswers }) {
  return (
    <SentFormSection {...layout} title={COPY.sections.notes}>
      {() => (
        <dl className="space-y-4">
          <OptionalAnswer
            label={COPY.questions.nutritionComment}
            value={answers.nutritionComment}
          />
          <OptionalAnswer
            label={COPY.questions.anythingElse}
            value={answers.anythingElse}
          />
        </dl>
      )}
    </SentFormSection>
  );
}

export function SentFormContent({
  form,
  wording,
  ratingsClassName,
  lead,
  fileAction,
  density = "default",
  headingLevel = "h2",
}: SentFormContentProps) {
  const layout: SentFormLayout = { density, headingLevel };

  return (
    <div
      className={cn("grid", {
        "gap-6": density === "default",
        "gap-3": density === "compact",
      })}
    >
      {lead}
      <Ratings
        {...layout}
        answers={form.answers}
        className={ratingsClassName}
        title={wording.feelingsTitle}
      />
      <Training {...layout} answers={form.answers} />
      <NutritionAndNotes {...layout} answers={form.answers} />
      <SentFormFiles
        {...layout}
        fileAction={fileAction}
        files={form.files}
        photosPrivacy={wording.photosPrivacy}
      />
    </div>
  );
}
