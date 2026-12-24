import { TriangleAlert } from "lucide-react";

import type { SentCheckInFormView } from "~/bounded-contexts/programs/check-in-forms/public/own-sent-check-in-forms";
import { OptionalAnswer } from "~/bounded-contexts/programs/check-in-forms/ui/shared/sent-form/sent-form-content";
import {
  type SentFormLayout,
  SentFormSection,
} from "~/bounded-contexts/programs/check-in-forms/ui/shared/sent-form/sent-form-section";

import { COACH_SENT_FORM_COPY } from "./coach-sent-form-copy";

const COPY = COACH_SENT_FORM_COPY.painReported;

type PainReportedFlagProps = SentFormLayout & {
  answers: SentCheckInFormView["answers"];
};

export function PainReportedFlag({
  answers,
  ...layout
}: PainReportedFlagProps) {
  if (!answers.pain) return null;

  return (
    <SentFormSection
      {...layout}
      icon={
        <TriangleAlert
          aria-hidden="true"
          className="shrink-0 text-feedback-danger"
          size={18}
        />
      }
      title={COPY.title}
    >
      {() => (
        <dl className="grid gap-4 @3xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] @3xl:gap-x-8">
          <OptionalAnswer label={COPY.where} value={answers.painWhere} />
          <OptionalAnswer label={COPY.when} value={answers.painWhen} />
        </dl>
      )}
    </SentFormSection>
  );
}
