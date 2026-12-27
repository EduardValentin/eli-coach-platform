import type { MealPlan } from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { MealWeek } from "./meal-week";

/** The meals of the day, shown as the week they serve. */
export function MealPlanPage({ mealPlan }: { mealPlan: MealPlan }) {
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <h2 className="font-heading text-display-md font-semibold tracking-tight text-text-primary">
          Meal plan
        </h2>
      </div>
      <div className="mt-6">
        <MealWeek mealPlan={mealPlan} />
      </div>
    </div>
  );
}
