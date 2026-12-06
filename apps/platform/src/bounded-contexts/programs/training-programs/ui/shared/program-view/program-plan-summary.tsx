import { useCalendarDayTimeZone } from "~/shared/design-system/lib";
import { Reading } from "~/shared/design-system/portal";
import type { ReactNode } from "react";

import {
  PlanCalendar,
  type CalendarDay,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import type { ProgramPlanView } from "~/bounded-contexts/programs/training-programs/public/program-page";

import {
  calendarDayOf,
  longDayMonthText,
  weekdayDayMonthText,
} from "./calendar-days";
import { DatedPlanTimeline } from "./dated-plan-timeline";

type PlanReading = { value: string; detail: string | null };

function planReading(calendar: PlanCalendar, today: CalendarDay): PlanReading {
  const position = calendar.positionOn(today);
  const ends = `ends ${longDayMonthText(calendar.lastDay())}`;

  switch (position.status) {
    case "in-plan":
      return {
        value: `Week ${position.weekOfPlan} of ${position.totalWeeks}`,
        detail: ends,
      };
    case "ended":
      return {
        value: `Ended ${longDayMonthText(calendar.lastDay())}`,
        detail: null,
      };
    case "before":
      return {
        value: `Starts ${longDayMonthText(calendar.blockSpan(0).firstDay)}`,
        detail: ends,
      };
  }
}

function inDaysText(days: number): string {
  if (days === 0) return "today";

  return days === 1 ? "in 1 day" : `in ${days} days`;
}

function checkInReading(
  calendar: PlanCalendar,
  today: CalendarDay,
): PlanReading | null {
  if (calendar.positionOn(today).status !== "in-plan") return null;
  const formDay = calendar.nextFormDayOnOrAfter(today);

  return {
    value: weekdayDayMonthText(formDay),
    detail: inDaysText(today.daysUntil(formDay)),
  };
}

type ProgramPlanSummaryProps = { plan: ProgramPlanView; reading?: ReactNode };

export function ProgramPlanSummary({ plan, reading }: ProgramPlanSummaryProps) {
  const timeZone = useCalendarDayTimeZone();
  const today = calendarDayOf(plan.now, timeZone);
  const calendar = PlanCalendar.of(
    calendarDayOf(plan.dayOne, timeZone),
    plan.blocks.map((block) => block.weeks),
    plan.checkInWeekday,
  );
  const weekReading = planReading(calendar, today);
  const formDayReading = checkInReading(calendar, today);

  return (
    <div className="@container">
      <div className="grid grid-cols-1 gap-6">
        <div className="grid grid-cols-1 gap-6">
          <dl className="grid grid-cols-2 content-start gap-x-6 gap-y-4 @3xl:flex @3xl:gap-x-10">
            <Reading
              as="dl-item"
              size="md"
              label="Plan"
              valueParity="plan-week-reading"
              {...weekReading}
            />
            {formDayReading && (
              <Reading
                as="dl-item"
                size="md"
                label="Next check-in form"
                valueParity="plan-check-in-reading"
                {...formDayReading}
              />
            )}
            {reading}
          </dl>
        </div>
        <DatedPlanTimeline
          blocks={plan.blocks}
          calendar={calendar}
          today={today}
        />
      </div>
    </div>
  );
}
