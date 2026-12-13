import { Pencil, Route } from "lucide-react";
import {
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
  type RefObject,
} from "react";
import { flushSync } from "react-dom";

import {
  EmptyState,
  SettingsBody,
  SettingsSection,
} from "~/shared/design-system/portal";
import { cardVariants } from "~/shared/design-system/primitives";
import { Tabs, TabsContent } from "~/shared/design-system/tabs";

import type {
  CalendarDay,
  Weekday,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { ArchivedMarkContext, type ArchivedMark } from "./archived-mark";
import { DayPanel } from "./day-panel";
import { ExerciseDetailProvider } from "./exercise-detail";
import { NutritionLifestyle } from "./nutrition-lifestyle";
import { ProgramPlanSummary, type PlanVoice } from "./program-plan-summary";
import { planStatusText, type ProgramReading } from "./program-reading";
import {
  programTextPlacement,
  type PlacedTexts,
} from "./program-text-placement";
import { WeekCard } from "./week-card";
import { WeekNav } from "./week-nav";
import { WeekRailTabs } from "./week-rail";
import type { WeekSelection } from "./week-selection";
import {
  clampedWeekOfPlan,
  currentWeekOfPlan,
  defaultWeekday,
  weekViewAt,
  type WeekDay,
  type WeekView,
} from "./week-view";
import { blockName, weekOfBlockText, weekOfPlanText } from "./week-wording";

type ExerciseDetailFooter = ComponentProps<
  typeof ExerciseDetailProvider
>["footer"];

export type UnwrittenBlock = { name: string; start: CalendarDay };

type PlanPlacement = "before-week" | "after-week";

type ProgramViewerProps = {
  reading: ProgramReading;
  selection: WeekSelection;
  planPlacement: PlanPlacement;
  planVoice: PlanVoice;
  planNotice?: ReactNode;
  archivedMark: ArchivedMark;
  exerciseDetailFooter?: ExerciseDetailFooter;
  unwrittenDescription: (block: UnwrittenBlock) => string;
  unwrittenAction?: ReactNode;
  versions: ReactNode;
};

const WEEK_HEADING_ID = "program-week";

/** A rest day shows nothing, so a requested rest day falls back to the default day too. */
function shownDayOf(
  week: WeekView,
  requested: Weekday | null,
): WeekDay | undefined {
  const chosen = week.days.find(
    (day) => day.weekday === requested && day.plan.kind !== "rest",
  );

  return (
    chosen ?? week.days.find((day) => day.weekday === defaultWeekday(week))
  );
}

function UnwrittenBlockPanel({
  description,
  action,
}: {
  description: string;
  action: ReactNode;
}) {
  return (
    <div className={cardVariants({ variant: "panel" })}>
      <EmptyState
        action={action}
        description={description}
        icon={Pencil}
        title="This block isn't written yet"
      />
    </div>
  );
}

type ProgramWeekCardProps = {
  week: WeekView;
  texts: PlacedTexts;
  currentWeek: number;
  note: string | null;
  rail: ReactNode;
  headingRef: RefObject<HTMLHeadingElement | null>;
  onChange: (weekOfPlan: number) => void;
  onFocusHeading: () => void;
};

function ProgramWeekCard({
  week,
  texts,
  currentWeek,
  note,
  rail,
  headingRef,
  onChange,
  onFocusHeading,
}: ProgramWeekCardProps) {
  return (
    <WeekCard
      nav={
        <WeekNav
          currentWeekOfPlan={currentWeek}
          headingId={WEEK_HEADING_ID}
          note={note}
          headingRef={headingRef}
          onChange={onChange}
          onFocusHeading={onFocusHeading}
          texts={texts.blockAndSplit}
          week={week}
        />
      }
      rail={rail}
      texts={texts.blockAndSplit}
      week={week}
    />
  );
}

/** A published version read week by week; what differs between readers is passed in. */
export function ProgramViewer({
  reading,
  selection,
  planPlacement,
  planVoice,
  planNotice,
  archivedMark,
  exerciseDetailFooter,
  unwrittenDescription,
  unwrittenAction,
  versions,
}: ProgramViewerProps) {
  const [announcement, setAnnouncement] = useState("");
  const headingRef = useRef<HTMLHeadingElement>(null);
  const week = weekViewAt(reading, clampedWeekOfPlan(reading, selection.week));
  const shownDay = shownDayOf(week, selection.day);
  const texts = programTextPlacement(reading, week.block);
  const currentWeek = currentWeekOfPlan(reading);

  function changeWeek(weekOfPlan: number) {
    const next = weekViewAt(reading, weekOfPlan);
    selection.choose({
      week: weekOfPlan === currentWeek ? null : weekOfPlan,
      day: null,
    });
    setAnnouncement(
      `${weekOfPlanText(next)}, ${weekOfBlockText(next, "long")}`,
    );
  }

  /** A week of an unwritten block remounts the card, so focus moves only once the chosen week has rendered. */
  function commitWeekChange(weekOfPlan: number) {
    flushSync(() => changeWeek(weekOfPlan));
  }

  function focusWeekHeading() {
    headingRef.current?.focus({ preventScroll: true });
  }

  function showWeek(weekOfPlan: number) {
    commitWeekChange(weekOfPlan);
    headingRef.current?.scrollIntoView();
    focusWeekHeading();
  }

  const plan = (
    <>
      <SettingsSection headingId="program-plan" icon={Route} title="Plan">
        <SettingsBody>
          <ProgramPlanSummary
            calendar={reading.calendar}
            lead={texts.plan}
            notice={planNotice}
            voice={planVoice}
            plan={reading.plan}
            shownWeek={week.weekOfPlan}
            today={reading.today}
            weekAction={{
              kind: "select",
              label: "Show in the week card",
              onSelect: showWeek,
            }}
          />
        </SettingsBody>
      </SettingsSection>
      <NutritionLifestyle texts={texts} />
    </>
  );

  return (
    <ArchivedMarkContext.Provider value={archivedMark}>
      <ExerciseDetailProvider footer={exerciseDetailFooter}>
        <div className="@container grid grid-cols-1 gap-6 lg:gap-8">
          {planPlacement === "before-week" && plan}
          <section
            aria-labelledby={WEEK_HEADING_ID}
            className="grid grid-cols-1 gap-3"
          >
            {week.isWritten && shownDay ? (
              <Tabs
                className="gap-3"
                onValueChange={(day) =>
                  selection.choose({ day: day as Weekday })
                }
                value={shownDay.weekday}
                variant="rail"
              >
                <ProgramWeekCard
                  currentWeek={currentWeek}
                  note={planStatusText(reading)}
                  headingRef={headingRef}
                  onChange={commitWeekChange}
                  onFocusHeading={focusWeekHeading}
                  rail={
                    <WeekRailTabs
                      days={week.days}
                      label={`Days of ${weekOfPlanText(week).toLowerCase()}`}
                      restDays="inert"
                      wrap="narrow-rows"
                    />
                  }
                  texts={texts}
                  week={week}
                />
                <TabsContent value={shownDay.weekday}>
                  <DayPanel
                    context={{ reading, week, texts }}
                    day={shownDay}
                    key={`${week.weekOfPlan}-${shownDay.weekday}`}
                  />
                </TabsContent>
              </Tabs>
            ) : (
              <>
                <ProgramWeekCard
                  currentWeek={currentWeek}
                  note={planStatusText(reading)}
                  headingRef={headingRef}
                  onChange={commitWeekChange}
                  onFocusHeading={focusWeekHeading}
                  rail={null}
                  texts={texts}
                  week={week}
                />
                <UnwrittenBlockPanel
                  action={unwrittenAction}
                  description={unwrittenDescription({
                    name: blockName(week.block),
                    start: week.blockStart,
                  })}
                />
              </>
            )}
            <p className="sr-only" role="status">
              {announcement}
            </p>
          </section>
          {planPlacement === "after-week" && plan}
          {versions}
        </div>
      </ExerciseDetailProvider>
    </ArchivedMarkContext.Provider>
  );
}
