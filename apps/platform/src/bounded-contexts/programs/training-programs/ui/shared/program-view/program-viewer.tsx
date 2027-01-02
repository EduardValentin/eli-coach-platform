import { Pencil, Route } from "lucide-react";
import {
  useId,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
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
import { CoachNotesCard } from "./coach-notes-card";
import {
  DayNutritionCard,
  type RecipeActions,
  type RecipeAddress,
} from "./day-nutrition-card";
import { DayPanel } from "./day-panel";
import { ExerciseDetailProvider } from "./exercise-detail";
import { LifestyleTexts } from "./lifestyle-texts";
import { ProgramPlanSummary, type PlanVoice } from "./program-plan-summary";
import {
  hasNutrition,
  isNotesOnly,
  nutritionOn,
  planStatusText,
  type ProgramReading,
} from "./program-reading";
import { programTextPlacement } from "./program-text-placement";
import { VIEW_LABELS, ViewSwitch } from "./view-switch";
import { WeekCard } from "./week-card";
import { WeekNav } from "./week-nav";
import { WeekRailTabs } from "./week-rail";
import type { ChosenDay, WeekSelection } from "./week-selection";
import {
  clampedWeekOfPlan,
  currentWeekOfPlan,
  openingWeekday,
  weekViewAt,
  type DatedWeekDay,
  type WeekView,
} from "./week-view";
import { blockName, planWeekText, weekOfBlockText } from "./week-wording";

type ExerciseDetailFooter = ComponentProps<
  typeof ExerciseDetailProvider
>["footer"];

export type UnwrittenBlock = { name: string; start: CalendarDay };

type ProgramViewerProps = {
  reading: ProgramReading;
  selection: WeekSelection;
  planVoice: PlanVoice;
  planNotice?: ReactNode;
  archivedMark: ArchivedMark;
  exerciseDetailFooter?: ExerciseDetailFooter;
  recipeAddress?: RecipeAddress;
  recipeActions?: RecipeActions;
  unwrittenDescription: (block: UnwrittenBlock) => string;
  unwrittenAction?: ReactNode;
  versions: ReactNode;
};

const WEEK_HEADING_ID = "program-week";

/** The week beside its day from the width that leaves both room; each column then measures itself. */
const COLUMNS_CLASS =
  "grid grid-cols-1 gap-4 @program-columns:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] @program-columns:items-start @program-columns:gap-6";

function shownDayOf(week: WeekView, requested: ChosenDay): DatedWeekDay {
  const shown = requested ?? openingWeekday(week);

  return week.days.find((day) => day.weekday === shown) ?? week.days[0];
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

/** A published version read week by week; what differs between readers is passed in. */
export function ProgramViewer({
  reading,
  selection,
  planVoice,
  planNotice,
  archivedMark,
  exerciseDetailFooter,
  recipeAddress,
  recipeActions,
  unwrittenDescription,
  unwrittenAction,
  versions,
}: ProgramViewerProps) {
  const [announcement, setAnnouncement] = useState("");
  const headingRef = useRef<HTMLHeadingElement>(null);
  const dayId = useId();
  const week = weekViewAt(reading, clampedWeekOfPlan(reading, selection.week));
  const shownDay = shownDayOf(week, selection.day);
  const texts = programTextPlacement(reading, week.block);
  const currentWeek = currentWeekOfPlan(reading);
  const offersNutrition = hasNutrition(reading);
  const shownView = offersNutrition ? selection.view : "training";
  const dayVersion = nutritionOn(reading, shownDay.date);
  const isDayEmpty =
    shownView === "nutrition" &&
    week.isWritten &&
    dayVersion !== null &&
    isNotesOnly(dayVersion.nutrition);
  const unwrittenViewPanel =
    offersNutrition && !week.isWritten
      ? { role: "tabpanel", "aria-label": VIEW_LABELS[shownView] }
      : {};
  const notes =
    shownView === "nutrition" &&
    week.isWritten &&
    dayVersion?.nutrition.notes ? (
      <CoachNotesCard notes={dayVersion.nutrition.notes} />
    ) : null;

  function changeWeek(weekOfPlan: number) {
    const next = weekViewAt(reading, weekOfPlan);
    selection.choose({
      week: weekOfPlan === currentWeek ? null : weekOfPlan,
      day: null,
    });
    setAnnouncement(`${planWeekText(next)}, ${weekOfBlockText(next, "long")}`);
  }

  /** An arrow that leaves the card hands its focus to the heading, so the chosen week renders before focus moves. */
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

  return (
    <ArchivedMarkContext.Provider value={archivedMark}>
      <ExerciseDetailProvider footer={exerciseDetailFooter}>
        <div className="@container/program grid grid-cols-1 gap-6">
          <Tabs
            className={COLUMNS_CLASS}
            onValueChange={(day) => selection.choose({ day: day as Weekday })}
            value={shownDay.weekday}
            variant="rail"
          >
            <div className="@container grid grid-cols-1 gap-4">
              {offersNutrition && (
                <ViewSwitch
                  controls={isDayEmpty ? undefined : dayId}
                  onChoose={(view) => selection.choose({ view })}
                  view={shownView}
                />
              )}
              <section aria-labelledby={WEEK_HEADING_ID}>
                <WeekCard
                  nav={
                    <WeekNav
                      currentWeekOfPlan={currentWeek}
                      headingId={WEEK_HEADING_ID}
                      headingRef={headingRef}
                      note={planStatusText(reading)}
                      onChange={commitWeekChange}
                      onFocusHeading={focusWeekHeading}
                      texts={texts.blockAndSplit}
                      week={week}
                    />
                  }
                  rail={
                    week.isWritten && (
                      <WeekRailTabs
                        days={week.days}
                        label={`Days of ${planWeekText(week).toLowerCase()}`}
                      />
                    )
                  }
                  texts={texts.blockAndSplit}
                  week={week}
                />
                <p className="sr-only" role="status">
                  {announcement}
                </p>
              </section>
              {notes && (
                <div className="hidden @program-columns/program:block">
                  {notes}
                </div>
              )}
            </div>
            <div className="@container">
              <div className="grid grid-cols-1 gap-4">
                <div
                  className="has-[>:empty]:hidden"
                  id={dayId}
                  {...unwrittenViewPanel}
                >
                  {week.isWritten ? (
                    <TabsContent value={shownDay.weekday}>
                      {shownView === "nutrition" ? (
                        <DayNutritionCard
                          day={shownDay}
                          recipeActions={recipeActions}
                          recipeAddress={recipeAddress}
                          version={dayVersion}
                        />
                      ) : (
                        <DayPanel
                          context={{ reading, week, texts }}
                          day={shownDay}
                          key={`${week.weekOfPlan}-${shownDay.weekday}`}
                        />
                      )}
                    </TabsContent>
                  ) : (
                    <UnwrittenBlockPanel
                      action={unwrittenAction}
                      description={unwrittenDescription({
                        name: blockName(week.block),
                        start: week.blockStart,
                      })}
                    />
                  )}
                </div>
                {notes && (
                  <div className="@program-columns/program:hidden">{notes}</div>
                )}
              </div>
              <LifestyleTexts parts={texts.lifestyle} />
            </div>
          </Tabs>
          <div className="grid grid-cols-1 gap-4">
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
            {versions}
          </div>
        </div>
      </ExerciseDetailProvider>
    </ArchivedMarkContext.Provider>
  );
}
