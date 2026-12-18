import {
  cn,
  DOCUMENT_META_CLASS,
  DOCUMENT_RULE_CLASS,
  DOCUMENT_SECTION_TITLE_CLASS,
} from "~/shared/design-system/lib";
import { Reading } from "~/shared/design-system/portal";
import { linkVariants } from "~/shared/design-system/primitives";

import type { ProgramTextTarget } from "~/bounded-contexts/programs/training-programs/public/program-editing";
import {
  BLOCK_RULE,
  BlockNumber,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/block-number";
import { longRangeText } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/calendar-days";
import { CheckInDayNote } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/check-in-day-note";
import { useDocumentWording } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/document-wording";
import type {
  WeekDay,
  WeekView,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/week-view";
import { weekOfBlockText } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/week-wording";

import { DocumentHeading } from "./document-editing";
import { LedProse } from "./document-prose";
import type { DocumentReading } from "./document-reading";
import {
  dayPageAnchor,
  GLANCE_ANCHOR,
  trainingDays,
  weekAnchor,
} from "./document-weeks";
import { DocumentTextSlot } from "./document-text-slot";
import { WeekAgenda } from "./week-agenda";

const CALIBRATION: ProgramTextTarget = { kind: "guide", key: "calibration" };

function WeekHead({ week, headingId }: { week: WeekView; headingId: string }) {
  const first = week.days[0].date;
  const last = week.days[week.days.length - 1].date;
  const wording = useDocumentWording();

  return (
    <header
      className={cn(
        "grid items-baseline gap-x-6 gap-y-1 sheet:grid-cols-[max-content_minmax(0,1fr)]",
        DOCUMENT_RULE_CLASS,
        BLOCK_RULE[week.block.type],
        "print:break-after-avoid",
      )}
    >
      <DocumentHeading
        className={cn(DOCUMENT_SECTION_TITLE_CLASS, "sheet:whitespace-nowrap")}
        id={headingId}
        level={3}
      >
        {longRangeText(first, last, wording.dates)}
      </DocumentHeading>
      <p
        className={cn(
          DOCUMENT_META_CLASS,
          "flex items-center gap-2 sheet:justify-self-end",
        )}
      >
        <BlockNumber block={week.block} index={week.blockIndex} size="xs" />
        {weekOfBlockText(week, "heading", wording)}
      </p>
    </header>
  );
}

export function WeekOverviewPage({
  reading,
  week,
}: {
  reading: DocumentReading;
  week: WeekView;
}) {
  const anchor = weekAnchor(week.weekOfPlan);
  const headingId = `${anchor}-heading`;
  const withPages = new Set(trainingDays(week).map((day) => day.weekday));
  const checkInWithoutPage = week.days.some(
    (day) => day.checkIn && !withPages.has(day.weekday),
  );
  const { glance, numbers, weeks } = useDocumentWording();

  return (
    <article
      aria-labelledby={headingId}
      className="space-y-document-gap print:break-before-page"
      id={anchor}
    >
      <WeekHead headingId={headingId} week={week} />
      <Reading
        label={weeks.dailySteps}
        size="document"
        unit={weeks.everyDay}
        value={numbers.whole(week.block.dailySteps)}
      />
      <a
        className={cn(
          linkVariants({ variant: "underlined", reach: "touch" }),
          "text-sm font-medium sheet:hidden",
        )}
        href={`#${GLANCE_ANCHOR}`}
      >
        {glance.backLink}
      </a>
      <WeekAgenda
        days={week.days}
        hrefOf={(day: WeekDay) =>
          withPages.has(day.weekday)
            ? `#${dayPageAnchor(week, day)}`
            : undefined
        }
        state={week.isWritten ? "planned" : "to-come"}
      />
      {checkInWithoutPage && (
        <CheckInDayNote size="document" weekOfPlan={week.weekOfPlan} />
      )}
      {week.calibration && (
        <DocumentTextSlot reading={reading} target={CALIBRATION}>
          {(text, lang) => <LedProse lang={lang} text={text} />}
        </DocumentTextSlot>
      )}
    </article>
  );
}
