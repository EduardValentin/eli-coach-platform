import { cn, EYEBROW_CLASS } from "~/shared/design-system/lib";
import { cardVariants } from "~/shared/design-system/primitives";

import type { Weekday } from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { CheckInDayNote } from "./check-in-day-note";
import type { PlacedTexts } from "./program-text-placement";
import {
  TextDisclosureGroup,
  TextDisclosurePanel,
  TextDisclosureTrigger,
} from "./text-disclosure";
import {
  dayDateText,
  dayLengthOf,
  dayPlanName,
  type DayContext,
  type WeekDay,
} from "./week-view";

function dayHeadingId(weekday: Weekday): string {
  return `program-day-${weekday}-heading`;
}

type DayAid = "legend" | "lowEnergy";

const AID_LABELS: Record<DayAid, string> = {
  legend: "How to read this",
  lowEnergy: "Low energy today?",
};

function aidsOf(day: WeekDay): DayAid[] {
  if (day.plan.kind === "session") return ["legend", "lowEnergy"];

  return day.plan.kind === "cardio" ? ["lowEnergy"] : [];
}

function writtenAids(day: WeekDay, texts: PlacedTexts): DayAid[] {
  return aidsOf(day).filter((aid) => texts[aid].length > 0);
}

function DayAidTriggers({ aids }: { aids: readonly DayAid[] }) {
  if (aids.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-x-6 gap-y-9">
      {aids.map((aid) => (
        <TextDisclosureTrigger key={aid} value={aid}>
          {AID_LABELS[aid]}
        </TextDisclosureTrigger>
      ))}
    </div>
  );
}

type DayHeaderProps = {
  day: WeekDay;
  weekOfPlan: number;
  aids: readonly DayAid[];
};

function DayHeader({ day, weekOfPlan, aids }: DayHeaderProps) {
  const length = dayLengthOf(day.plan)?.shown;

  return (
    <div className="px-4 pt-4 pb-2 @3xl:px-6 @3xl:pt-6 @3xl:pb-3">
      <p
        className={cn(
          EYEBROW_CLASS,
          "mb-1 flex flex-wrap items-center gap-x-2",
        )}
      >
        {day.isToday && (
          <>
            <span className="text-text-primary">Today</span>
            <span aria-hidden="true">·</span>
          </>
        )}
        {dayDateText(day)}
      </p>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 pb-1">
        <h3
          className="font-heading text-2xl tracking-tight text-text-primary outline-none"
          id={dayHeadingId(day.weekday)}
          tabIndex={-1}
        >
          {dayPlanName(day.plan)}
        </h3>
        {length && (
          <p className="text-sm text-text-secondary tabular-nums">{length}</p>
        )}
      </div>
      {day.checkIn && (
        <div className="pb-1">
          <CheckInDayNote weekOfPlan={weekOfPlan} />
        </div>
      )}
      <DayAidTriggers aids={aids} />
    </div>
  );
}

type DayPanelProps = { day: WeekDay; context: DayContext };

export function DayPanel({ day, context }: DayPanelProps) {
  const aids = writtenAids(day, context.texts);

  return (
    <TextDisclosureGroup>
      <section
        aria-labelledby={dayHeadingId(day.weekday)}
        className={cn(
          cardVariants({ variant: "panel" }),
          "scroll-mt-(--portal-top-bar-clearance) overflow-hidden",
        )}
        data-parity="day"
        data-parity-root="DayPanel"
        id={`program-day-${day.weekday}`}
      >
        <DayHeader aids={aids} day={day} weekOfPlan={context.week.weekOfPlan} />
        {aids.map((aid) => (
          <TextDisclosurePanel
            headingLevel="h4"
            key={aid}
            parts={context.texts[aid]}
            value={aid}
          />
        ))}
      </section>
    </TextDisclosureGroup>
  );
}
