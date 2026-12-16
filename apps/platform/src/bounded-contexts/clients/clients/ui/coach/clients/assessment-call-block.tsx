import {
  ABSENT_VALUE,
  formatDayMonthYear,
  PhoneLink,
  useCalendarDayTimeZone,
} from "~/shared/design-system/lib";
import {
  CollapsiblePortalWidget,
  Reading,
} from "~/shared/design-system/portal";
import { Video } from "lucide-react";

import {
  formatClockTime,
  formatShortDay,
} from "~/shared/time-format/call-moment";
import { findCountry } from "~/shared/contact/countries";
import {
  labelForGender,
  labelForPrimaryGoal,
} from "~/bounded-contexts/scheduling/assessment-calls/ui/shared/visitor-profile-display";
import type { CoachClient } from "~/bounded-contexts/clients/clients/public/coach-clients";

const CALENDAR_DATE_TIME_ZONE = "UTC";

type AssessmentCallBlockProps = {
  client: Pick<CoachClient, "assessmentCall">;
};

function shortCallMoment(startsAt: string, timeZone: string): string {
  const instant = new Date(startsAt);

  return `${formatShortDay(instant, timeZone)} · ${formatClockTime(instant, timeZone)}`;
}

export function AssessmentCallBlock({ client }: AssessmentCallBlockProps) {
  const { assessmentCall } = client;
  const timeZone = useCalendarDayTimeZone();

  return (
    <CollapsiblePortalWidget
      className="mb-8"
      headingId="assessment-call-panel-heading"
      icon={Video}
      title="Assessment call"
    >
      <dl className="grid grid-cols-2 gap-5 sm:grid-cols-4">
        <Reading
          as="dl-item"
          className="col-span-full sm:col-span-1"
          label="Call"
          value={shortCallMoment(assessmentCall.startsAt, timeZone)}
        />
        <Reading
          as="dl-item"
          label="Name"
          value={`${assessmentCall.firstName} ${assessmentCall.lastName}`.trim()}
        />
        <Reading as="dl-item" label="Email" value={assessmentCall.email} />
        <Reading
          as="dl-item"
          label="Date of birth"
          value={formatDayMonthYear(
            assessmentCall.dateOfBirth,
            CALENDAR_DATE_TIME_ZONE,
          )}
        />
        <Reading
          as="dl-item"
          label="Gender"
          value={labelForGender(assessmentCall.gender)}
        />
        <Reading
          as="dl-item"
          label="Country"
          value={
            findCountry(assessmentCall.country)?.name ?? assessmentCall.country
          }
        />
        <Reading
          as="dl-item"
          label="Phone"
          value={<PhoneLink phone={assessmentCall.phone} />}
        />
        <Reading
          as="dl-item"
          label="Primary goal"
          value={labelForPrimaryGoal(assessmentCall.primaryGoal)}
        />
        <Reading
          as="dl-item"
          className="col-span-full"
          label="Booking notes"
          value={assessmentCall.notes ?? ABSENT_VALUE}
        />
      </dl>
    </CollapsiblePortalWidget>
  );
}
