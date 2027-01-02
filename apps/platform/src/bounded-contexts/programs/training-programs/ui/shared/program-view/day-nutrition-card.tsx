import { ChevronRight } from "lucide-react";
import { useId, type ReactNode } from "react";
import { Link } from "react-router";

import { cn, WIDGET_TITLE_CLASS } from "~/shared/design-system/lib";
import { ItemVisual } from "~/shared/design-system/primitives";

import {
  foodGlyphOf,
  foodTintOf,
  recipeGlyphOf,
  recipeTintOf,
} from "~/bounded-contexts/programs/nutrition-library/public/nutrition-visuals";
import {
  CycleEstimate,
  DayNutritionReading,
  type CyclePhase,
  type DayNutritionItem,
  type DayNutritionMeal,
  type DayTargets,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import type { VersionNutritionView } from "~/bounded-contexts/programs/training-programs/public/program-page";

import { CyclePhaseDot } from "./cycle-phase-dot";
import { DAY_CARD_CLASS, DAY_TITLE_CLASS, QUIET_INK_CLASS } from "./day-layout";
import { ICON_TINT_CLASS } from "./icon-tint";
import { NutritionTiles } from "./nutrition-tiles";
import {
  CYCLE_PHASE_LABELS,
  formatCalories,
  itemDetail,
  mealsHeading,
  targetsHeading,
} from "./nutrition-wording";
import { isNotesOnly } from "./program-reading";
import type { DatedWeekDay } from "./week-view";

export type DayRecipeItem = Extract<DayNutritionItem, { kind: "recipe" }>;

type PicturedItem =
  | Pick<DayRecipeItem, "kind" | "icon" | "name">
  | Pick<Extract<DayNutritionItem, { kind: "food" }>, "kind" | "icon" | "name">;

/** The recipe the plan places in a row, whatever she swapped it for. */
export function placedRecipeIdOf(recipe: DayRecipeItem): string {
  return recipe.swappedFrom?.placedRecipeId ?? recipe.id;
}

const CYCLE_ESTIMATE = new CycleEstimate();

function PhaseName({ phase }: { phase: CyclePhase }) {
  return (
    <p className="flex items-center gap-2 text-sm text-text-secondary">
      <CyclePhaseDot phase={phase} />
      {CYCLE_PHASE_LABELS[phase]}
    </p>
  );
}

function TargetTiles({
  targets: { calories, protein, carbs, fat },
}: {
  targets: DayTargets;
}) {
  return (
    <div className="mt-3">
      <NutritionTiles
        kcalTone="quiet"
        macros={{ kcal: calories, protein, carb: carbs, fat }}
      />
    </div>
  );
}

function appearanceOf(item: PicturedItem) {
  return item.kind === "recipe"
    ? { glyph: recipeGlyphOf(item.icon), tint: recipeTintOf(item.icon) }
    : { glyph: foodGlyphOf(item.icon), tint: foodTintOf(item.icon) };
}

export function ItemIcon({ item }: { item: PicturedItem }) {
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

function PlainItem({ item }: { item: DayNutritionItem }) {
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

function RecipeLink({ recipe, to }: { recipe: DayRecipeItem; to: string }) {
  const detail = itemDetail(recipe);

  return (
    <Link
      className="group flex min-h-12 min-w-0 flex-1 items-start gap-2 rounded-compact"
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

/** A recipe she can open, with what she may do to it at the row's end and what went wrong under the row. */
function RecipeRow({
  row,
  to,
  actions,
}: {
  row: RecipeRowContext;
  to: string;
  actions?: RecipeActions;
}) {
  return (
    <>
      <div className="flex items-center gap-3">
        <RecipeLink recipe={row.item} to={to} />
        {actions?.controlOf(row)}
      </div>
      {actions?.problemOf(row)}
    </>
  );
}

type RecipeReader = {
  addressOf?: (recipe: DayRecipeItem) => string;
  rowOf: (item: DayRecipeItem) => RecipeRowContext;
  actions?: RecipeActions;
};

function DayMeal({
  meal,
  reader: { addressOf, rowOf, actions },
}: {
  meal: DayNutritionMeal;
  reader: RecipeReader;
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
          <li
            className="grid gap-1.5"
            key={item.kind === "recipe" ? placedRecipeIdOf(item) : index}
          >
            {item.kind === "recipe" && addressOf ? (
              <RecipeRow
                actions={actions}
                row={rowOf(item)}
                to={addressOf(item)}
              />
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

export type RecipeRowContext = {
  item: DayRecipeItem;
  day: DatedWeekDay;
  versionNumber: number;
};

/**
 * What a reader may do to a recipe she can open on this day: the control at
 * the row's end, a line under the row, and anything rendered once for the card.
 * The control stands beside the recipe's link in one row element, and the
 * card's heading, which names its section, can be given focus.
 */
export type RecipeActions = {
  controlOf(row: RecipeRowContext): ReactNode;
  problemOf(row: RecipeRowContext): ReactNode;
  aside: ReactNode;
};

type DayNutritionCardProps = {
  version: VersionNutritionView | null;
  day: DatedWeekDay;
  recipeAddress?: RecipeAddress;
  recipeActions?: RecipeActions;
};

/** A day's targets and meals; nothing when notes are all the nutrition its version has. */
export function DayNutritionCard({
  version,
  day,
  recipeAddress,
  recipeActions,
}: DayNutritionCardProps) {
  const headingId = useId();
  if (version === null) {
    return (
      <p className={cn(DAY_CARD_CLASS, QUIET_INK_CLASS)}>
        Your plan had no nutrition on this day.
      </p>
    );
  }
  const { versionNumber } = version;
  if (isNotesOnly(version.nutrition)) return null;
  const { targets, phase, meals } = DayNutritionReading.on(
    version,
    day.date,
    CYCLE_ESTIMATE,
  );
  const reader: RecipeReader = {
    addressOf:
      recipeAddress &&
      ((recipe) => recipeAddress({ placedRecipeId: recipe.id, versionNumber })),
    rowOf: (item) => ({ item, day, versionNumber }),
    actions: recipeActions,
  };
  // The recipe page reads a recipe placed in a meal of the week, so a phase extra's recipe has no page to lead to.
  const extraIds = new Set(
    phase ? version.nutrition.phaseExtras[phase].map(({ id }) => id) : [],
  );

  return (
    <section aria-labelledby={headingId} className={DAY_CARD_CLASS}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h3
          className={cn(DAY_TITLE_CLASS, {
            "outline-none": recipeActions !== undefined,
          })}
          id={headingId}
          tabIndex={recipeActions ? -1 : undefined}
        >
          {targets ? targetsHeading(day) : mealsHeading(day)}
        </h3>
        {phase && <PhaseName phase={phase} />}
      </div>
      {targets && <TargetTiles targets={targets} />}
      {meals.length > 0 && (
        <ul className="mt-4">
          {meals.map((meal) => (
            <DayMeal
              key={meal.id}
              meal={meal}
              reader={
                extraIds.has(meal.id)
                  ? { ...reader, addressOf: undefined }
                  : reader
              }
            />
          ))}
        </ul>
      )}
      {!targets && meals.length === 0 && (
        <p className={cn(QUIET_INK_CLASS, "mt-3")}>
          No meals planned for this day.
        </p>
      )}
      {recipeActions?.aside}
    </section>
  );
}
