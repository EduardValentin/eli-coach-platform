import type { ReactNode } from "react";

import { useDocumentWording } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/document-wording";
import {
  cn,
  DOCUMENT_EYEBROW_CLASS,
  DOCUMENT_RULE_CLASS,
  DOCUMENT_SECTION_TITLE_CLASS,
} from "~/shared/design-system/lib";

import { BLOCK_RULE } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/block-number";
import { CheckInDayNote } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/check-in-day-note";
import type {
  WeekDay,
  WeekView,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/week-view";
import {
  dayDateText,
  dayPlanName,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/week-wording";

import { DAY_TILE_COLUMNS_CLASS, DayTile } from "./day-tile";
import { dayPageAnchor } from "./document-weeks";

type DayPageRhythm = "tight" | "gap";

const RHYTHM_CLASS: Record<DayPageRhythm, string> = {
  tight: "space-y-document-tight",
  gap: "space-y-document-gap",
};

function ruleOf(week: WeekView, day: WeekDay): string {
  return day.plan.kind === "cardio"
    ? "border-training-recovery"
    : BLOCK_RULE[week.block.type];
}

type HeadIds = { date: string; heading: string };

function DayPageHead({
  week,
  day,
  ids,
}: {
  week: WeekView;
  day: WeekDay;
  ids: HeadIds;
}) {
  const { dates } = useDocumentWording();

  return (
    <header
      className={cn(
        "grid items-center",
        DAY_TILE_COLUMNS_CLASS,
        DOCUMENT_RULE_CLASS,
        ruleOf(week, day),
        "print:break-after-avoid",
      )}
    >
      <DayTile className="phone:hidden" day={day} />
      <div className="grid min-w-0 gap-0.5">
        <p
          className={cn(DOCUMENT_EYEBROW_CLASS, "mb-1 sheet:sr-only")}
          id={ids.date}
        >
          {dayDateText(day, dates)}
        </p>
        <h4 className={DOCUMENT_SECTION_TITLE_CLASS} id={ids.heading}>
          {dayPlanName(day.plan)}
        </h4>
        {day.checkIn && (
          <CheckInDayNote size="document" weekOfPlan={week.weekOfPlan} />
        )}
      </div>
    </header>
  );
}

type DayPageProps = {
  week: WeekView;
  day: WeekDay;
  rhythm: DayPageRhythm;
  children: ReactNode;
};

/** A training day's printed page: its head, ruled in the block's colour or the recovery colour, over the day's content. */
export function DayPage({ week, day, rhythm, children }: DayPageProps) {
  const anchor = dayPageAnchor(week, day);
  const ids: HeadIds = { date: `${anchor}-date`, heading: `${anchor}-heading` };

  return (
    <article
      aria-labelledby={`${ids.date} ${ids.heading}`}
      className={cn(RHYTHM_CLASS[rhythm], "print:break-before-page")}
      id={anchor}
    >
      <DayPageHead day={day} ids={ids} week={week} />
      {children}
    </article>
  );
}
