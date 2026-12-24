import { cn, useCalendarDayTimeZone } from "~/shared/design-system/lib";
import {
  EmptyState,
  PortalBackLink,
  PortalPageHeader,
} from "~/shared/design-system/portal";
import {
  cardVariants,
  SectionEyebrow,
} from "~/shared/design-system/primitives";
import { ClipboardCheck } from "lucide-react";
import { useId } from "react";

import type {
  OwnSentCheckInFormsView,
  SentCheckInFormRowView,
} from "~/bounded-contexts/programs/check-in-forms/public/own-sent-check-in-forms";
import { canonicalZoneOf } from "~/bounded-contexts/programs/check-in-forms/public/own-check-in-form";
import { sentCheckInFormPath } from "~/bounded-contexts/programs/check-in-forms/public/paths";
import { SentFormRowLink } from "~/bounded-contexts/programs/check-in-forms/ui/shared/sent-form-row-link";
import { formatClockTime } from "~/shared/time-format/call-moment";

import { CHECK_IN_FORM_COPY } from "../check-in-form-copy";
import { groupSentFormsByMonth, type SentFormMonth } from "./sent-form-months";

type SentCheckInFormsScreenProps = {
  view: OwnSentCheckInFormsView;
  programHref: string;
};

const COPY = CHECK_IN_FORM_COPY.sentForms;

function SentFormRow({
  form,
  timeZone,
}: {
  form: SentCheckInFormRowView;
  timeZone: string;
}) {
  const sentAt = new Date(form.sentAt);

  return (
    <li className="border-b border-border-subtle last:border-b-0">
      <SentFormRowLink
        detail={`at ${formatClockTime(sentAt, timeZone)}`}
        href={sentCheckInFormPath(form.id)}
        sentAt={sentAt}
        timeZone={timeZone}
      />
    </li>
  );
}

function SentFormMonthGroup({
  month,
  timeZone,
}: {
  month: SentFormMonth;
  timeZone: string;
}) {
  const eyebrowId = useId();

  return (
    <section>
      <SectionEyebrow className="mb-3" id={eyebrowId} variant="muted">
        {month.label}
      </SectionEyebrow>
      <div
        className={cn(cardVariants({ variant: "panel" }), "overflow-hidden")}
      >
        <ul aria-labelledby={eyebrowId}>
          {month.forms.map((form) => (
            <SentFormRow key={form.id} form={form} timeZone={timeZone} />
          ))}
        </ul>
      </div>
    </section>
  );
}

export function SentCheckInFormsScreen({
  view,
  programHref,
}: SentCheckInFormsScreenProps) {
  const timeZone = canonicalZoneOf(useCalendarDayTimeZone());
  const months = groupSentFormsByMonth(view.forms, timeZone);

  return (
    <div>
      <PortalBackLink to={programHref}>{COPY.back}</PortalBackLink>
      <PortalPageHeader title={COPY.title} />
      {months.length === 0 ? (
        <div className={cardVariants({ variant: "panel" })}>
          <EmptyState
            description={COPY.empty.description}
            icon={ClipboardCheck}
            title={COPY.empty.title}
          />
        </div>
      ) : (
        <div className="space-y-6">
          {months.map((month) => (
            <SentFormMonthGroup
              key={month.key}
              month={month}
              timeZone={timeZone}
            />
          ))}
        </div>
      )}
    </div>
  );
}
