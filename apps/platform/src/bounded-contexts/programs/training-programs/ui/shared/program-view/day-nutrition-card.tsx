import { useId } from "react";

import { cn, WIDGET_TITLE_CLASS } from "~/shared/design-system/lib";
import {
  cardVariants,
  ItemVisual,
  ValueTile,
} from "~/shared/design-system/primitives";

import {
  foodGlyphOf,
  foodTintOf,
  MACRO_TILE_TONE,
  recipeGlyphOf,
  recipeTintOf,
} from "~/bounded-contexts/programs/nutrition-library/public/nutrition-visuals";
import {
  CycleEstimate,
  DayNutritionReading,
  WEEKDAYS,
  type CyclePhase,
  type DayTargets,
  type NutritionItem,
  type NutritionMeal,
  type VersionNutrition,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { DAY_GUTTER_CLASS, QUIET_INK_CLASS } from "./day-layout";
import {
  CYCLE_PHASE_FILL_CLASS,
  CYCLE_PHASE_LABELS,
  formatCalories,
  gramsText,
  itemDetail,
  mealsHeading,
  targetsHeading,
} from "./nutrition-wording";
import type { DatedWeekDay } from "./week-view";

const CARD_CLASS = cn(
  cardVariants({ variant: "panel" }),
  DAY_GUTTER_CLASS,
  "py-4 @md:py-5",
);

const ICON_TINT_CLASS: Record<ReturnType<typeof foodTintOf>, string> = {
  teal: "bg-brand-secondary-surface text-brand-secondary",
  amber: "bg-tint-amber-soft text-text-secondary",
};

const CYCLE_ESTIMATE = new CycleEstimate();

function isNotesOnly({ targets, mealWeek }: VersionNutrition): boolean {
  return (
    targets === null &&
    WEEKDAYS.every((weekday) => mealWeek[weekday].length === 0)
  );
}

function PhaseName({ phase }: { phase: CyclePhase }) {
  return (
    <p className="flex items-center gap-2 text-sm text-text-secondary">
      <span
        aria-hidden="true"
        className={cn(
          "size-2.5 shrink-0 rounded-full",
          CYCLE_PHASE_FILL_CLASS[phase],
        )}
      />
      {CYCLE_PHASE_LABELS[phase]}
    </p>
  );
}

function TargetTiles({ targets }: { targets: DayTargets }) {
  return (
    <dl className="mt-3 grid grid-cols-4 gap-2">
      <ValueTile
        label="kcal"
        tone="quiet"
        value={formatCalories(targets.calories)}
      />
      <ValueTile
        label="P"
        tone={MACRO_TILE_TONE.protein}
        value={gramsText(targets.protein)}
      />
      <ValueTile
        label="C"
        tone={MACRO_TILE_TONE.carb}
        value={gramsText(targets.carbs)}
      />
      <ValueTile
        label="F"
        tone={MACRO_TILE_TONE.fat}
        value={gramsText(targets.fat)}
      />
    </dl>
  );
}

function appearanceOf(item: NutritionItem) {
  return item.kind === "recipe"
    ? { glyph: recipeGlyphOf(item.icon), tint: recipeTintOf(item.icon) }
    : { glyph: foodGlyphOf(item.icon), tint: foodTintOf(item.icon) };
}

function MealItem({ item }: { item: NutritionItem }) {
  const { glyph, tint } = appearanceOf(item);
  const detail = itemDetail(item);

  return (
    <li className="flex items-start gap-2">
      <div aria-hidden="true" className="shrink-0">
        <ItemVisual
          className={cn("size-12 rounded-compact", ICON_TINT_CLASS[tint])}
          icon={glyph}
          iconSize={24}
          name={item.name}
        />
      </div>
      <div className={cn("min-w-0 flex-1", { "self-center": detail === null })}>
        <p className={cn(WIDGET_TITLE_CLASS, "wrap-anywhere")}>{item.name}</p>
        {detail && (
          <p className="text-sm text-text-secondary tabular-nums">{detail}</p>
        )}
      </div>
    </li>
  );
}

function DayMeal({ meal }: { meal: NutritionMeal }) {
  return (
    <li className="grid gap-2 border-t border-border-subtle py-4 last:pb-0">
      <div className="flex items-baseline gap-3 text-sm text-text-secondary">
        <time className="shrink-0 font-semibold tabular-nums">{meal.time}</time>
        <p className="min-w-0 flex-1 font-semibold wrap-anywhere">
          {meal.name}
        </p>
        <p className="shrink-0 whitespace-nowrap tabular-nums">
          {`${formatCalories(meal.calories)} kcal`}
        </p>
      </div>
      <ul className="grid gap-2">
        {meal.items.map((item, index) => (
          <MealItem item={item} key={index} />
        ))}
      </ul>
    </li>
  );
}

type DayNutritionCardProps = {
  nutrition: VersionNutrition | null;
  day: DatedWeekDay;
};

/** A day's targets and meals; nothing when notes are all the nutrition its version has. */
export function DayNutritionCard({ nutrition, day }: DayNutritionCardProps) {
  const headingId = useId();
  if (nutrition === null) {
    return (
      <p className={cn(CARD_CLASS, QUIET_INK_CLASS)}>
        Your plan had no nutrition on this day.
      </p>
    );
  }
  if (isNotesOnly(nutrition)) return null;
  const { targets, phase, meals } = DayNutritionReading.on(
    nutrition,
    day.date,
    CYCLE_ESTIMATE,
  );

  return (
    <section aria-labelledby={headingId} className={CARD_CLASS}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h3
          className="font-heading text-[1.375rem]/7 tracking-tight text-text-primary"
          id={headingId}
        >
          {targets ? targetsHeading(day) : mealsHeading(day)}
        </h3>
        {phase && <PhaseName phase={phase} />}
      </div>
      {targets && <TargetTiles targets={targets} />}
      {meals.length > 0 && (
        <ul className="mt-4">
          {meals.map((meal) => (
            <DayMeal key={meal.id} meal={meal} />
          ))}
        </ul>
      )}
      {!targets && meals.length === 0 && (
        <p className={cn(QUIET_INK_CLASS, "mt-3")}>
          No meals planned for this day.
        </p>
      )}
    </section>
  );
}
