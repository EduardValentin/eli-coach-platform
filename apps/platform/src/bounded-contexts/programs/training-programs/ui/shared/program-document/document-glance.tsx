import { DOCUMENT_SECTION_TITLE_CLASS } from "~/shared/design-system/lib";

import { DatedPlanTimeline } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/dated-plan-timeline";

import type { DocumentReading } from "./document-reading";
import { GLANCE_ANCHOR, publicationWeek, weekAnchor } from "./document-weeks";

const HEADING_ID = `${GLANCE_ANCHOR}-heading`;

export function DocumentGlance({ reading }: { reading: DocumentReading }) {
  const from = publicationWeek(reading);

  return (
    <section
      aria-labelledby={HEADING_ID}
      className="space-y-document-gap"
      data-parity-root="DocumentGlance"
      data-print-keep
      id={GLANCE_ANCHOR}
    >
      <h2 className={DOCUMENT_SECTION_TITLE_CLASS} id={HEADING_ID}>
        Your program at a glance
      </h2>
      <DatedPlanTimeline
        blocks={reading.plan.blocks}
        calendar={reading.calendar}
        today={reading.today}
        weekAction={{
          kind: "anchor",
          hrefOf: (week) => (week >= from ? `#${weekAnchor(week)}` : null),
          checkInWeekday: reading.plan.checkInWeekday,
        }}
      />
    </section>
  );
}
