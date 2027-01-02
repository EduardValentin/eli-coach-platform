import { SlidersHorizontal } from "lucide-react";
import type { ComponentProps, ReactNode, Ref } from "react";

import { Button } from "~/shared/design-system/primitives";

import type { CyclePhase } from "~/bounded-contexts/programs/training-programs/public/program-editing";
import {
  CYCLE_PHASE_LABELS,
  formatCalories,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/nutrition-wording";

import { MealWeek } from "./meal-week";
import { MEALS_PANEL_TITLE } from "./meals-panel";
import { NoticeStack } from "./nutrition-notices";
import { OptionSelect } from "./option-select";
import { extrasTitle, phaseWeekLabel, type PhaseWeek } from "./phase-week";

/** The button that opens a panel beside the page, and whether that panel is on screen. */
export type MealsPanelToggle = {
  open: boolean;
  onToggle: () => void;
  button: Ref<HTMLButtonElement>;
};

/** The phases whose week the coach can look at, and the one shown in place of the base week. */
export type PhaseView = {
  weeks: PhaseWeek[];
  shown: PhaseWeek | null;
  onShow: (phase: CyclePhase | null) => void;
  extrasPanel: MealsPanelToggle;
};

type MealPlanPageProps = Omit<ComponentProps<typeof MealWeek>, "phaseWeek"> & {
  mealsPanel: MealsPanelToggle;
  phaseView: PhaseView;
  /** Stand between the heading row and the week. */
  notices?: ReactNode;
};

const BASE_WEEK = { value: "base", label: "Base week" } as const;

function PanelButton({
  panel,
  title,
}: {
  panel: MealsPanelToggle;
  title: string;
}) {
  return (
    <Button
      aria-expanded={panel.open}
      onClick={panel.onToggle}
      ref={panel.button}
      size="sm"
      variant="outline"
    >
      <SlidersHorizontal aria-hidden="true" />
      {title}
    </Button>
  );
}

function NoExtrasLine({ phase, change }: PhaseWeek) {
  return (
    <p className="w-full text-sm text-text-secondary sm:w-auto sm:max-w-64 sm:text-right">
      {`${CYCLE_PHASE_LABELS[phase]} is ${formatCalories(Math.abs(change))} kcal below the base week, so it has no extras.`}
    </p>
  );
}

function WeekSelect({ weeks, shown, onShow }: PhaseView) {
  return (
    <div className="w-full sm:w-52">
      <OptionSelect
        label="Week shown"
        onChange={(value) => onShow(value === BASE_WEEK.value ? null : value)}
        options={[
          BASE_WEEK,
          ...weeks.map((week) => ({
            value: week.phase,
            label: phaseWeekLabel(week),
          })),
        ]}
        value={shown?.phase ?? BASE_WEEK.value}
      />
    </div>
  );
}

export function MealPlanPage({
  mealsPanel,
  phaseView,
  notices,
  dailyTargets,
  ...week
}: MealPlanPageProps) {
  const { shown, weeks, extrasPanel } = phaseView;

  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <h2 className="mr-auto font-heading text-display-md font-semibold tracking-tight text-text-primary">
          Meal plan
        </h2>
        {shown === null && (
          <PanelButton panel={mealsPanel} title={MEALS_PANEL_TITLE} />
        )}
        {shown?.takesExtras === true && (
          <PanelButton panel={extrasPanel} title={extrasTitle(shown.phase)} />
        )}
        {shown?.takesExtras === false && <NoExtrasLine {...shown} />}
        {weeks.length > 0 && <WeekSelect {...phaseView} />}
      </div>
      {notices && <NoticeStack>{notices}</NoticeStack>}
      <div className="mt-6">
        <MealWeek
          {...week}
          dailyTargets={shown?.targets ?? dailyTargets}
          phaseWeek={shown}
        />
      </div>
    </div>
  );
}
