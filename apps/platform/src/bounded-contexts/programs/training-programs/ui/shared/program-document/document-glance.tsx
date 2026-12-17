import { DOCUMENT_SECTION_TITLE_CLASS } from "~/shared/design-system/lib";

import {
  DatedPlanTimeline,
  type TimelineWeekAction,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/dated-plan-timeline";

import { DocumentHeading } from "./document-editing";
import type { DocumentReading } from "./document-reading";
import { GLANCE_ANCHOR, publicationWeek, weekAnchor } from "./document-weeks";

const HEADING_ID = `${GLANCE_ANCHOR}-heading`;

/** `anchored` links each printed week to its page; `plain` links none, for a part whose week pages are not on the page. */
type GlanceWeeks = "anchored" | "plain";

function weekActionOf(
  reading: DocumentReading,
  weeks: GlanceWeeks,
): TimelineWeekAction {
  const { checkInWeekday } = reading.plan;
  if (weeks === "plain") return { kind: "none", checkInWeekday };
  const from = publicationWeek(reading);

  return {
    kind: "anchor",
    hrefOf: (week) => (week >= from ? `#${weekAnchor(week)}` : null),
    checkInWeekday,
  };
}

export function DocumentGlance({
  reading,
  weeks = "anchored",
}: {
  reading: DocumentReading;
  weeks?: GlanceWeeks;
}) {
  return (
    <section
      aria-labelledby={HEADING_ID}
      className="space-y-document-gap print:break-inside-avoid"
      id={GLANCE_ANCHOR}
    >
      <DocumentHeading
        className={DOCUMENT_SECTION_TITLE_CLASS}
        id={HEADING_ID}
        level={2}
      >
        Your program at a glance
      </DocumentHeading>
      <DatedPlanTimeline
        blocks={reading.plan.blocks}
        calendar={reading.calendar}
        today={reading.today}
        weekAction={weekActionOf(reading, weeks)}
      />
    </section>
  );
}
