import { SlidersHorizontal } from "lucide-react";
import type { Ref } from "react";

import { Button } from "~/shared/design-system/primitives";

import type { MealPlan } from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { MealWeek } from "./meal-week";
import { MEALS_PANEL_TITLE } from "./meals-panel";

/** The button that opens the meals panel beside the page, and whether that panel is on screen. */
export type MealsPanelToggle = {
  open: boolean;
  onToggle: () => void;
  button: Ref<HTMLButtonElement>;
};

type MealPlanPageProps = { mealPlan: MealPlan; mealsPanel: MealsPanelToggle };

/** The meals of the day, shown as the week they serve. */
export function MealPlanPage({ mealPlan, mealsPanel }: MealPlanPageProps) {
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <h2 className="font-heading text-display-md font-semibold tracking-tight text-text-primary">
          Meal plan
        </h2>
        <Button
          aria-expanded={mealsPanel.open}
          onClick={mealsPanel.onToggle}
          ref={mealsPanel.button}
          size="sm"
          variant="outline"
        >
          <SlidersHorizontal aria-hidden="true" />
          {MEALS_PANEL_TITLE}
        </Button>
      </div>
      <div className="mt-6">
        <MealWeek mealPlan={mealPlan} />
      </div>
    </div>
  );
}
