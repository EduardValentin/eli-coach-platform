import { cn, EYEBROW_CLASS } from "~/shared/design-system/lib";
import { cardVariants } from "~/shared/design-system/primitives";

import type { ReactNode } from "react";

import type {
  CardioIntensity,
  CardioSession,
  Weekday,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { CheckInDayNote } from "./check-in-day-note";
import { EffortKey } from "./effort-key";
import type { PlacedTexts } from "./program-text-placement";
import { SegmentBlock, SegmentList } from "./segment-block";
import { SessionContent } from "./session-content";
import {
  DisclosurePanel,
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

type DayAid = "legend" | "effort" | "lowEnergy";

/** What a day's aids explain: the program's texts, and the efforts its cardio asks for. */
type AidSources = {
  texts: PlacedTexts;
  intensities: readonly CardioIntensity[];
};

const AID_LABELS: Record<DayAid, string> = {
  legend: "How to read this",
  effort: "Effort levels",
  lowEnergy: "Low energy today?",
};

const INTENSITY_ORDER: readonly CardioIntensity[] = [
  "easy",
  "moderate",
  "hard",
];

/** The intensities a cardio day asks for, from easy to hard. */
function intensitiesOf(cardio: CardioSession | null): CardioIntensity[] {
  const used = new Set(cardio?.segments.map((segment) => segment.intensity));

  return INTENSITY_ORDER.filter((intensity) => used.has(intensity));
}

function aidsOf(day: WeekDay): DayAid[] {
  if (day.plan.kind === "session") return ["legend", "lowEnergy"];

  return day.plan.kind === "cardio" ? ["effort", "lowEnergy"] : [];
}

function writtenAids(day: WeekDay, sources: AidSources): DayAid[] {
  return aidsOf(day).filter((aid) =>
    aid === "effort"
      ? sources.intensities.length > 0
      : sources.texts[aid].length > 0,
  );
}

function DayAidPanels({
  aids,
  sources,
}: {
  aids: readonly DayAid[];
  sources: AidSources;
}) {
  return aids.map((aid) =>
    aid === "effort" ? (
      <DisclosurePanel key={aid} value={aid}>
        <EffortKey intensities={sources.intensities} />
      </DisclosurePanel>
    ) : (
      <TextDisclosurePanel
        headingLevel="h4"
        key={aid}
        parts={sources.texts[aid]}
        value={aid}
      />
    ),
  );
}

type CardioContentProps = {
  cardio: CardioSession;
  intensities: readonly CardioIntensity[];
  context: DayContext;
};

function CardioContent({ cardio, intensities, context }: CardioContentProps) {
  const effort = intensities.includes("moderate") ? "wide" : "narrow";

  return (
    <SegmentList segments={cardio.segments}>
      {(segment, index) => (
        <SegmentBlock
          exercisesById={context.reading.exercisesById}
          layout={{ heads: index === 0 ? "shown" : "hidden", effort }}
          place={{ number: index + 1, count: cardio.segments.length }}
          segment={segment}
        />
      )}
    </SegmentList>
  );
}

function dayContent(
  day: WeekDay,
  {
    context,
    intensities,
  }: { context: DayContext; intensities: readonly CardioIntensity[] },
): ReactNode {
  const { plan } = day;
  if (plan.kind === "session") {
    return <SessionContent context={context} session={plan.session} />;
  }
  if (plan.kind === "rest" || plan.cardio.segments.length === 0) return null;

  return (
    <CardioContent
      cardio={plan.cardio}
      context={context}
      intensities={intensities}
    />
  );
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
  const intensities = intensitiesOf(
    day.plan.kind === "cardio" ? day.plan.cardio : null,
  );
  const sources = { texts: context.texts, intensities };
  const aids = writtenAids(day, sources);
  const content = dayContent(day, { context, intensities });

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
        <DayAidPanels aids={aids} sources={sources} />
        {content && (
          <div className="border-t border-border-subtle">{content}</div>
        )}
      </section>
    </TextDisclosureGroup>
  );
}
