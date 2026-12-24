import {
  cn,
  formatDayMonth,
  useCalendarDayTimeZone,
} from "~/shared/design-system/lib";
import {
  SettingsBody,
  SettingsRows,
  SettingsSection,
} from "~/shared/design-system/portal";
import { Badge, Button } from "~/shared/design-system/primitives";
import { ChevronDown, ClipboardCheck, TriangleAlert } from "lucide-react";
import { type ReactNode, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";

import type {
  CheckInFormMarks,
  ClientCheckInFormsView,
  CoachSentCheckInFormRowView,
  FormExpectationView,
} from "~/bounded-contexts/programs/check-in-forms/public/client-check-in-forms";
import { canonicalZoneOf } from "~/bounded-contexts/programs/check-in-forms/public/own-check-in-form";
import { coachCheckInFormPath } from "~/bounded-contexts/programs/check-in-forms/public/paths";
import { SentFormRowLink } from "~/bounded-contexts/programs/check-in-forms/ui/shared/sent-form-row-link";
import { possessivePronoun } from "~/bounded-contexts/scheduling/assessment-calls/ui/shared/visitor-profile-display";
import type { VisitorGender } from "~/bounded-contexts/scheduling/public/visitor";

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

function hasMarks({ isNew, reportsPain }: CheckInFormMarks): boolean {
  return isNew || reportsPain;
}

function MarkBadges({ isNew, reportsPain }: CheckInFormMarks) {
  return (
    <span className="flex min-w-0 max-w-full flex-wrap gap-2">
      {isNew && <Badge tone="pending">{COPY.new}</Badge>}
      {isNew && reportsPain && " "}
      {reportsPain && (
        <Badge className="block shrink whitespace-normal" tone="danger">
          <TriangleAlert
            aria-hidden="true"
            className="-mt-0.5 mr-1 inline size-3"
          />
          {COPY.painReported}
        </Badge>
      )}
    </span>
  );
}

function SentForms({
  clientId,
  forms,
}: {
  clientId: string;
  forms: CoachSentCheckInFormRowView[];
}) {
  const timeZone = canonicalZoneOf(useCalendarDayTimeZone());
  const [showsAll, setShowsAll] = useState(false);
  const listId = useId();
  const list = useRef<HTMLUListElement>(null);
  const control = useRef<HTMLButtonElement>(null);
  const olderForms = forms.slice(LATEST_FORMS);
  const olderCount = olderForms.length;
  const hiddenMarks: CheckInFormMarks = {
    isNew: !showsAll && olderForms.some((form) => form.isNew),
    reportsPain: !showsAll && olderForms.some((form) => form.reportsPain),
  };
  const controlHasMarks = hasMarks(hiddenMarks);
  const controlLabel = showsAll
    ? COPY.showLatest(LATEST_FORMS)
    : COPY.showOlder(olderCount);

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
          <li key={form.id}>
            <SentFormRowLink
              className="sm:px-6"
              href={coachCheckInFormPath({ clientId, formId: form.id })}
              marks={
                hasMarks(form) && (
                  <MarkBadges
                    isNew={form.isNew}
                    reportsPain={form.reportsPain}
                  />
                )
              }
              sentAt={new Date(form.sentAt)}
              timeZone={timeZone}
            />
          </li>
        ))}
      </ul>
      {olderCount > 0 && (
        <div className="px-2 py-2 sm:px-3">
          <Button
            aria-controls={listId}
            aria-expanded={showsAll}
            aria-label={
              controlHasMarks
                ? COPY.showOlderIncluding(olderCount, hiddenMarks)
                : undefined
            }
            className={cn({
              "h-auto min-h-(--size-control-sm) shrink whitespace-normal py-1.5 text-left leading-normal":
                controlHasMarks,
            })}
            onClick={toggleOlder}
            ref={control}
            size="sm"
            variant="ghost"
          >
            {controlHasMarks ? (
              <span className="flex min-w-0 flex-col items-start gap-x-2 gap-y-1.5 sm:flex-row sm:flex-wrap sm:items-center">
                <span>{controlLabel}</span> <MarkBadges {...hiddenMarks} />
              </span>
            ) : (
              controlLabel
            )}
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
