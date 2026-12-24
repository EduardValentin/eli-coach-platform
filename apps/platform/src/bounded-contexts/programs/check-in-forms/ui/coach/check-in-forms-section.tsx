import {
  cn,
  formatDayMonth,
  useCalendarDayTimeZone,
  VALUE_CLASS,
} from "~/shared/design-system/lib";
import {
  SettingsBody,
  SettingsRows,
  SettingsSection,
} from "~/shared/design-system/portal";
import { Badge, Button } from "~/shared/design-system/primitives";
import { ChevronDown, ChevronRight, ClipboardCheck } from "lucide-react";
import { type ReactNode, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Link } from "react-router";

import type {
  ClientCheckInFormsView,
  FormExpectationView,
} from "~/bounded-contexts/programs/check-in-forms/public/client-check-in-forms";
import { canonicalZoneOf } from "~/bounded-contexts/programs/check-in-forms/public/own-check-in-form";
import type { SentCheckInFormRowView } from "~/bounded-contexts/programs/check-in-forms/public/own-sent-check-in-forms";
import { coachCheckInFormPath } from "~/bounded-contexts/programs/check-in-forms/public/paths";
import { possessivePronoun } from "~/bounded-contexts/scheduling/assessment-calls/ui/shared/visitor-profile-display";
import type { VisitorGender } from "~/bounded-contexts/scheduling/public/visitor";
import { formatDayFirstDate } from "~/shared/time-format/call-moment";

import { COACH_CHECK_IN_FORM_COPY } from "./coach-check-in-form-copy";

const COPY = COACH_CHECK_IN_FORM_COPY.section;
const HEADING_ID = "client-check-in-forms";
const LATEST_FORMS = 5;

type CheckInFormsSectionProps = {
  client: { clientId: string; gender: VisitorGender };
  view: ClientCheckInFormsView;
};

/** A due day is a calendar day, so it reads the same in every zone. */
function dueDayText(day: string): string {
  return formatDayMonth(day, "UTC");
}

function DueLine({ day }: { day: string }) {
  return (
    <p className="flex flex-wrap items-center gap-2 px-5 py-4 text-sm text-text-primary sm:px-6">
      <Badge tone="pending">{COPY.due}</Badge>{" "}
      <span>{COPY.dueSince(dueDayText(day))}</span>
    </p>
  );
}

function SentFormRow({ sentAt, href }: { sentAt: string; href: string }) {
  const timeZone = canonicalZoneOf(useCalendarDayTimeZone());

  return (
    <li>
      <Link
        className="flex min-h-12 items-center justify-between gap-4 px-5 py-4 transition-colors hover:bg-surface-subtle sm:px-6"
        data-focus-inset
        to={href}
      >
        <span className={VALUE_CLASS}>
          {formatDayFirstDate(new Date(sentAt), timeZone)}
        </span>
        <ChevronRight
          aria-hidden="true"
          className="size-4 shrink-0 text-text-secondary"
        />
      </Link>
    </li>
  );
}

function SentForms({
  clientId,
  forms,
}: {
  clientId: string;
  forms: SentCheckInFormRowView[];
}) {
  const [showsAll, setShowsAll] = useState(false);
  const listId = useId();
  const list = useRef<HTMLUListElement>(null);
  const control = useRef<HTMLButtonElement>(null);
  const olderCount = forms.length - LATEST_FORMS;

  function toggleOlder() {
    flushSync(() => setShowsAll(!showsAll));

    if (showsAll) {
      control.current?.scrollIntoView({ block: "nearest" });
    } else {
      list.current?.querySelectorAll("a")[LATEST_FORMS]?.focus();
    }
  }

  return (
    <>
      <ul
        aria-labelledby={HEADING_ID}
        className="divide-y divide-border-subtle"
        id={listId}
        ref={list}
      >
        {(showsAll ? forms : forms.slice(0, LATEST_FORMS)).map((form) => (
          <SentFormRow
            href={coachCheckInFormPath({ clientId, formId: form.id })}
            key={form.id}
            sentAt={form.sentAt}
          />
        ))}
      </ul>
      {olderCount > 0 && (
        <div className="px-2 py-2 sm:px-3">
          <Button
            aria-controls={listId}
            aria-expanded={showsAll}
            onClick={toggleOlder}
            ref={control}
            size="sm"
            variant="ghost"
          >
            {showsAll
              ? COPY.showLatest(LATEST_FORMS)
              : COPY.showOlder(olderCount)}
            <ChevronDown
              aria-hidden="true"
              className={cn({ "rotate-180": showsAll })}
            />
          </Button>
        </div>
      )}
    </>
  );
}

function noFormsText(
  expectation: Exclude<FormExpectationView, { status: "due-since" }>,
  gender: VisitorGender,
): ReactNode {
  switch (expectation.status) {
    case "awaiting-program":
      return COPY.awaitingProgram(possessivePronoun(gender).lower);
    case "first-due-on":
      return (
        <>
          {COPY.firstDueOn}{" "}
          <span className="whitespace-nowrap">
            {dueDayText(expectation.day)}.
          </span>
        </>
      );
    case "nothing-due":
      return COPY.noneSent;
  }
}

export function CheckInFormsSection({
  client,
  view,
}: CheckInFormsSectionProps) {
  const { forms, expectation } = view;

  return (
    <SettingsSection
      className="mb-8"
      headingId={HEADING_ID}
      icon={ClipboardCheck}
      title={COPY.title}
    >
      {forms.length === 0 && expectation.status !== "due-since" ? (
        <SettingsBody>
          <p className="text-sm text-text-secondary">
            {noFormsText(expectation, client.gender)}
          </p>
        </SettingsBody>
      ) : (
        <SettingsRows>
          {expectation.status === "due-since" && (
            <DueLine day={expectation.day} />
          )}
          {forms.length > 0 && (
            <SentForms clientId={client.clientId} forms={forms} />
          )}
        </SettingsRows>
      )}
    </SettingsSection>
  );
}
