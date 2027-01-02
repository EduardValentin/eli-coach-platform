import { ChevronRight } from "lucide-react";
import { useId } from "react";
import { Link } from "react-router";

import { cn, WIDGET_TITLE_CLASS } from "~/shared/design-system/lib";
import { ItemVisual, ValueTile } from "~/shared/design-system/primitives";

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
  type CyclePhase,
  type DayTargets,
  type NutritionItem,
  type NutritionMeal,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import type { VersionNutritionView } from "~/bounded-contexts/programs/training-programs/public/program-page";

import { CyclePhaseDot } from "./cycle-phase-dot";
import { DAY_CARD_CLASS, DAY_TITLE_CLASS, QUIET_INK_CLASS } from "./day-layout";
import { ICON_TINT_CLASS } from "./icon-tint";
import {
  CYCLE_PHASE_LABELS,
  formatCalories,
  gramsText,
  itemDetail,
  mealsHeading,
  targetsHeading,
} from "./nutrition-wording";
import { isNotesOnly } from "./program-reading";
import type { DatedWeekDay } from "./week-view";

type RecipeItem = Extract<NutritionItem, { kind: "recipe" }>;

const CYCLE_ESTIMATE = new CycleEstimate();

function PhaseName({ phase }: { phase: CyclePhase }) {
  return (
    <p className="flex items-center gap-2 text-sm text-text-secondary">
      <CyclePhaseDot phase={phase} />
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

function ItemIcon({ item }: { item: NutritionItem }) {
  const { glyph, tint } = appearanceOf(item);

  return (
    <div aria-hidden="true" className="shrink-0">
      <ItemVisual
        className={cn("size-12 rounded-compact", ICON_TINT_CLASS[tint])}
        icon={glyph}
        iconSize={24}
        name={item.name}
      />
    </div>
  );
}

function ItemDetail({ detail }: { detail: string }) {
  return <p className="text-sm text-text-secondary tabular-nums">{detail}</p>;
}

function PlainItem({ item }: { item: NutritionItem }) {
  const detail = itemDetail(item);

  return (
    <div className="flex items-start gap-2">
      <ItemIcon item={item} />
      <div className={cn("min-w-0 flex-1", { "self-center": detail === null })}>
        <p className={cn(WIDGET_TITLE_CLASS, "wrap-anywhere")}>{item.name}</p>
        {detail && <ItemDetail detail={detail} />}
      </div>
    </div>
  );
}

function RecipeLink({ recipe, to }: { recipe: RecipeItem; to: string }) {
  const detail = itemDetail(recipe);

  return (
    <Link
      className="group flex min-h-12 items-start gap-2 rounded-compact"
      to={to}
    >
      <ItemIcon item={recipe} />
      <div
        className={cn("flex min-w-0 items-center gap-2", {
          "self-center": detail === null,
        })}
      >
        <div className="min-w-0">
          <p
            className={cn(
              WIDGET_TITLE_CLASS,
              "wrap-anywhere transition-colors group-hover:text-primary group-active:text-primary",
            )}
          >
            {recipe.name}
          </p>
          {detail && <ItemDetail detail={detail} />}
        </div>
        <ChevronRight
          aria-hidden="true"
          className="size-4 shrink-0 text-text-secondary transition-colors group-hover:text-primary group-active:text-primary"
        />
      </div>
    </Link>
  );
}

function DayMeal({
  meal,
  addressOf,
}: {
  meal: NutritionMeal;
  addressOf?: (recipe: RecipeItem) => string;
}) {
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
          <li key={item.kind === "recipe" ? item.id : index}>
            {item.kind === "recipe" && addressOf ? (
              <RecipeLink recipe={item} to={addressOf(item)} />
            ) : (
              <PlainItem item={item} />
            )}
          </li>
        ))}
      </ul>
    </li>
  );
}

/** Where a reader opens a recipe placed in a version; a reader without one sees recipes as plain text. */
export type RecipeAddress = (recipe: {
  placedRecipeId: string;
  versionNumber: number;
}) => string;

type DayNutritionCardProps = {
  version: VersionNutritionView | null;
  day: DatedWeekDay;
  recipeAddress?: RecipeAddress;
};

/** A day's targets and meals; nothing when notes are all the nutrition its version has. */
export function DayNutritionCard({
  version,
  day,
  recipeAddress,
}: DayNutritionCardProps) {
  const headingId = useId();
  if (version === null) {
    return (
      <p className={cn(DAY_CARD_CLASS, QUIET_INK_CLASS)}>
        Your plan had no nutrition on this day.
      </p>
    );
  }
  const { versionNumber, nutrition } = version;
  if (isNotesOnly(nutrition)) return null;
  const { targets, phase, meals } = DayNutritionReading.on(
    nutrition,
    day.date,
    CYCLE_ESTIMATE,
  );
  const addressOf =
    recipeAddress &&
    ((recipe: RecipeItem) =>
      recipeAddress({ placedRecipeId: recipe.id, versionNumber }));

  return (
    <section aria-labelledby={headingId} className={DAY_CARD_CLASS}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h3 className={DAY_TITLE_CLASS} id={headingId}>
          {targets ? targetsHeading(day) : mealsHeading(day)}
        </h3>
        {phase && <PhaseName phase={phase} />}
      </div>
      {targets && <TargetTiles targets={targets} />}
      {meals.length > 0 && (
        <ul className="mt-4">
          {meals.map((meal) => (
            <DayMeal addressOf={addressOf} key={meal.id} meal={meal} />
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
