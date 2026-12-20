import {
  cardVariants,
  buttonVariants,
} from "~/shared/design-system/primitives";
import { useCalendarDayTimeZone } from "~/shared/design-system/lib";
import {
  EmptyState,
  PortalBackLink,
  PortalPageHeader,
  Reading,
} from "~/shared/design-system/portal";
import { SearchX } from "lucide-react";
import { Link } from "react-router";

import { canonicalZoneOf } from "~/bounded-contexts/programs/check-in-forms/public/own-check-in-form";
import type { OwnSentCheckInFormView } from "~/bounded-contexts/programs/check-in-forms/public/own-sent-check-in-forms";
import { CLIENT_SENT_CHECK_IN_FORMS_PATH } from "~/bounded-contexts/programs/check-in-forms/public/paths";
import { formatCallSchedule } from "~/shared/time-format/call-moment";

import { CHECK_IN_FORM_COPY } from "../check-in-form-copy";
import { SentFormFiles } from "./sent-form-files";
import { SentFormSection } from "./sent-form-section";

type SentAnswers = Extract<
  OwnSentCheckInFormView,
  { state: "form" }
>["answers"];

type RatingField = keyof typeof COPY.ratings;

const COPY = CHECK_IN_FORM_COPY.sentForm;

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

function OptionalAnswer({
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

function Ratings({ answers }: { answers: SentAnswers }) {
  return (
    <SentFormSection title={COPY.sections.feelings}>
      {() => (
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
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

function Training({ answers }: { answers: SentAnswers }) {
  return (
    <SentFormSection title={COPY.sections.training}>
      {() => (
        <dl className="space-y-4">
          <TextAnswer
            label={CHECK_IN_FORM_COPY.sessionsDone.question}
            value={String(answers.sessionsDone)}
          />
          <TextAnswer
            label={CHECK_IN_FORM_COPY.wentWell}
            value={answers.wentWell}
          />
          <TextAnswer
            label={CHECK_IN_FORM_COPY.wasHard}
            value={answers.wasHard}
          />
          <TextAnswer
            label={CHECK_IN_FORM_COPY.pain.question}
            value={
              answers.pain
                ? CHECK_IN_FORM_COPY.pain.yes
                : CHECK_IN_FORM_COPY.pain.no
            }
          />
          {answers.pain && (
            <>
              <OptionalAnswer
                label={CHECK_IN_FORM_COPY.painWhere}
                value={answers.painWhere}
              />
              <OptionalAnswer
                label={CHECK_IN_FORM_COPY.painWhen}
                value={answers.painWhen}
              />
            </>
          )}
        </dl>
      )}
    </SentFormSection>
  );
}

function NutritionAndNotes({ answers }: { answers: SentAnswers }) {
  return (
    <SentFormSection title={COPY.sections.notes}>
      {() => (
        <dl className="space-y-4">
          <OptionalAnswer
            label={CHECK_IN_FORM_COPY.nutritionComment}
            value={answers.nutritionComment}
          />
          <OptionalAnswer
            label={CHECK_IN_FORM_COPY.anythingElse}
            value={answers.anythingElse}
          />
        </dl>
      )}
    </SentFormSection>
  );
}

function SentFormNotFound() {
  return (
    <div>
      <PortalPageHeader title={COPY.title} />
      <EmptyState
        action={
          <Link
            className={buttonVariants({ size: "sm" })}
            to={CLIENT_SENT_CHECK_IN_FORMS_PATH}
          >
            {COPY.notFound.link}
          </Link>
        }
        description={COPY.notFound.description}
        icon={SearchX}
        title={COPY.notFound.title}
      />
    </div>
  );
}

export function SentCheckInFormScreen({
  view,
}: {
  view: OwnSentCheckInFormView;
}) {
  const timeZone = canonicalZoneOf(useCalendarDayTimeZone());

  if (view.state === "not-found") return <SentFormNotFound />;

  return (
    <div>
      <PortalBackLink to={CLIENT_SENT_CHECK_IN_FORMS_PATH}>
        {COPY.back}
      </PortalBackLink>
      <PortalPageHeader
        subtitle={COPY.sentOn(
          formatCallSchedule(new Date(view.sentAt), timeZone),
        )}
        title={COPY.title}
      />
      <div className="grid gap-6">
        <Ratings answers={view.answers} />
        <Training answers={view.answers} />
        <NutritionAndNotes answers={view.answers} />
        <SentFormFiles files={view.files} />
      </div>
    </div>
  );
}
