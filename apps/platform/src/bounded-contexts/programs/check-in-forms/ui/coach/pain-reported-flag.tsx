import { TriangleAlert } from "lucide-react";

import type { SentCheckInFormView } from "~/bounded-contexts/programs/check-in-forms/public/own-sent-check-in-forms";
import { OptionalAnswer } from "~/bounded-contexts/programs/check-in-forms/ui/shared/sent-form/sent-form-content";
import { SentFormSection } from "~/bounded-contexts/programs/check-in-forms/ui/shared/sent-form/sent-form-section";

import { COACH_CHECK_IN_FORM_COPY } from "./coach-check-in-form-copy";

const COPY = COACH_CHECK_IN_FORM_COPY.form.painReported;

type PainReportedFlagProps = {
  answers: SentCheckInFormView["answers"];
};

export function PainReportedFlag({ answers }: PainReportedFlagProps) {
  if (!answers.pain) return null;

  return (
    <SentFormSection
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
