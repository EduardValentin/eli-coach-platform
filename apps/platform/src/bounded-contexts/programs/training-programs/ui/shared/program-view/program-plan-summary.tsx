import {
  cn,
  LABEL_CLASS,
  useCalendarDayTimeZone,
} from "~/shared/design-system/lib";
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
import {
  DatedPlanTimeline,
  type TimelineWeekAction,
} from "./dated-plan-timeline";
import type { PlacedTexts } from "./program-text-placement";
import { TemplateBody, type TemplateParagraph } from "./text-parts";

/** Whose words the plan is read in; the client's page will read it in hers. */
export type PlanVoice = "coach";

const LEAD_LABELS: Record<PlanVoice, { focus: string; note: string }> = {
  coach: { focus: "Focus", note: "Personal note" },
};

type LeadSize = "lg" | "base";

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

type LeadTextProps = {
  label: string;
  paragraphs: readonly TemplateParagraph[];
  size: LeadSize;
};

function LeadText({ label, paragraphs, size }: LeadTextProps) {
  if (paragraphs.length === 0) return null;

  return (
    <div>
      <dt className={LABEL_CLASS}>{label}</dt>
      <dd className="mt-1">
        <TemplateBody
          className={cn("max-w-2xl text-text-primary", {
            "text-lg font-medium": size === "lg",
            "text-base": size === "base",
          })}
          paragraphs={paragraphs}
        />
      </dd>
    </div>
  );
}

type ProgramPlanSummaryProps = {
  plan: ProgramPlanView;
  voice: PlanVoice;
  lead?: PlacedTexts["plan"];
  reading?: ReactNode;
  shownWeek?: number;
  weekAction: TimelineWeekAction;
};

export function ProgramPlanSummary({
  plan,
  voice,
  lead,
  reading,
  shownWeek,
  weekAction,
}: ProgramPlanSummaryProps) {
  const timeZone = useCalendarDayTimeZone();
  const today = calendarDayOf(plan.now, timeZone);
  const calendar = PlanCalendar.of(
    calendarDayOf(plan.dayOne, timeZone),
    plan.blocks.map((block) => block.weeks),
    plan.checkInWeekday,
  );
  const weekReading = planReading(calendar, today);
  const formDayReading = checkInReading(calendar, today);
  const shownLead =
    lead && (lead.focus.length > 0 || lead.note.length > 0) ? lead : null;
  const hasLead = shownLead !== null;
  const labels = LEAD_LABELS[voice];

  return (
    <div className="@container">
      <div className="grid grid-cols-1 gap-6">
        <div
          className={cn("grid grid-cols-1 gap-6", {
            "@3xl:grid-cols-[minmax(0,1fr)_auto] @3xl:gap-10": hasLead,
          })}
        >
          {shownLead && (
            <dl className="grid gap-4" data-parity="plan-lead">
              <LeadText
                label={labels.focus}
                paragraphs={shownLead.focus}
                size="lg"
              />
              <LeadText
                label={labels.note}
                paragraphs={shownLead.note}
                size="base"
              />
            </dl>
          )}
          <dl
            className={cn(
              "grid grid-cols-2 content-start gap-x-6 gap-y-4 @3xl:flex @3xl:gap-x-10",
              {
                "@3xl:border-l @3xl:border-border-subtle @3xl:pl-10": hasLead,
              },
            )}
          >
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
          shownWeek={shownWeek}
          today={today}
          weekAction={weekAction}
        />
      </div>
    </div>
  );
}
