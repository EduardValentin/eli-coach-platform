import { SlidersHorizontal } from "lucide-react";
import type { ComponentProps, ReactNode, Ref } from "react";

import { Button } from "~/shared/design-system/primitives";

import { MealWeek } from "./meal-week";
import { MEALS_PANEL_TITLE } from "./meals-panel";
import { NoticeStack } from "./nutrition-notices";

/** The button that opens the meals panel beside the page, and whether that panel is on screen. */
export type MealsPanelToggle = {
  open: boolean;
  onToggle: () => void;
  button: Ref<HTMLButtonElement>;
};

type MealPlanPageProps = ComponentProps<typeof MealWeek> & {
  mealsPanel: MealsPanelToggle;
  /** Stand between the heading row and the week. */
  notices?: ReactNode;
};

export function MealPlanPage({
  mealsPanel,
  notices,
  ...week
}: MealPlanPageProps) {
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
      {notices && <NoticeStack>{notices}</NoticeStack>}
      <div className="mt-6">
        <MealWeek {...week} />
      </div>
    </div>
  );
}
