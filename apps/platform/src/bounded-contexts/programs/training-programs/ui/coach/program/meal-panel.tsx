import { ArrowRight, Minus, Plus, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";

import { cn, WIDGET_TITLE_CLASS } from "~/shared/design-system/lib";
import {
  Button,
  IconActionButton,
  InlineProblem,
  UnitInput,
  ValueTile,
} from "~/shared/design-system/primitives";

import { MACRO_TILE_TONE } from "~/bounded-contexts/programs/nutrition-library/public/nutrition-visuals";
import {
  MealFilling,
  MOST_ITEMS_IN_A_MEAL,
  WEEKDAY_LABELS,
  type DailyTargets,
  type MealPlan,
  type MealSlot,
  type PlaceableNutrition,
  type PlacedFood,
  type PlacedIngredient,
  type PlacedItem,
  type PlacedRecipe,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import {
  SidePanelFrame,
  SidePanelTitle,
  type SidePanelPresentation,
} from "~/bounded-contexts/programs/training-programs/ui/shared/side-panel/side-panel-frame";

import {
  AnnouncementRegion,
  useAnnouncement,
  useEditorAnnouncer,
} from "./editor-announcer";
import { MealTotals, type Macros } from "./meal-totals";
import { GRAMS_PROBLEM, parseGrams } from "./row-fields";
import { formatCalories } from "./target-figures";
import { usePendingFocus } from "./use-pending-focus";

type MealPanelProps = {
  slot: MealSlot;
  mealPlan: MealPlan;
  dailyTargets: DailyTargets | undefined;
  nutritionLibrary: PlaceableNutrition;
  presentation: SidePanelPresentation;
  onChange: (update: (current: MealPlan) => MealPlan) => void;
  onOpenMeal: (slot: MealSlot) => void;
  onClose: () => void;
};

function cellOf({ day, mealId }: MealSlot): HTMLElement | null {
  return document.querySelector<HTMLElement>(
    `[data-meal-cell][data-day="${day}"][data-meal-id="${mealId}"]`,
  );
}

/** Whether the focus is on a control that did not open the meal, such as the toggle of a panel that covered it. */
function isFocusElsewhere(): boolean {
  const focused = document.activeElement;

  return (
    focused !== null &&
    focused !== document.body &&
    !focused.matches("[data-meal-cell]")
  );
}

function MealTiles({ macros }: { macros: Macros }) {
  return (
    <dl className="mt-4 grid grid-cols-4 gap-2">
      <ValueTile
        label="kcal"
        tone="quiet"
        value={formatCalories(macros.kcal)}
      />
      <ValueTile
        label="P"
        tone={MACRO_TILE_TONE.protein}
        value={`${macros.protein}g`}
      />
      <ValueTile
        label="C"
        tone={MACRO_TILE_TONE.carb}
        value={`${macros.carb}g`}
      />
      <ValueTile
        label="F"
        tone={MACRO_TILE_TONE.fat}
        value={`${macros.fat}g`}
      />
    </dl>
  );
}

type ItemHeadProps = {
  item: PlacedItem;
  onRemove: () => void;
  amount?: ReactNode;
  problem?: ReactNode;
};

function ItemHead({ item, onRemove, amount, problem }: ItemHeadProps) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto_2rem] items-center gap-x-2">
      <div>
        <h3 className={cn(WIDGET_TITLE_CLASS, "wrap-anywhere")}>{item.name}</h3>
        <p className="text-sm text-text-secondary tabular-nums">
          {`${formatCalories(MealTotals.ofItem(item).kcal)} kcal`}
        </p>
      </div>
      {amount}
      <span className="col-start-3 flex items-center justify-center">
        <IconActionButton
          hint="Remove"
          icon={Minus}
          label={`Remove ${item.name}`}
          onClick={onRemove}
        />
      </span>
      {problem && <div className="col-span-3 mt-1.5">{problem}</div>}
    </div>
  );
}

function IngredientRow({ name, method, grams }: PlacedIngredient) {
  return (
    <li className="flex justify-between gap-3 border-b border-border-subtle py-2.5 text-sm">
      <span className="min-w-0 wrap-anywhere text-text-primary">
        {name}
        <span className="text-text-secondary">{` · ${method}`}</span>
      </span>{" "}
      <span className="whitespace-nowrap text-text-secondary">
        <span className="font-semibold text-text-primary tabular-nums">
          {grams}
        </span>
        {" g"}
      </span>
    </li>
  );
}

type RecipeInMealProps = { recipe: PlacedRecipe; onRemove: () => void };

function RecipeInMeal({ recipe, onRemove }: RecipeInMealProps) {
  return (
    <>
      <ItemHead item={recipe} onRemove={onRemove} />
      {recipe.ingredients.length > 0 && (
        <ul aria-label={`Ingredients of ${recipe.name}`} className="mt-2">
          {recipe.ingredients.map((ingredient, index) => (
            <IngredientRow key={index} {...ingredient} />
          ))}
        </ul>
      )}
    </>
  );
}

type FoodInMealProps = {
  food: PlacedFood;
  onGrams: (grams: number) => void;
  onRemove: () => void;
};

function FoodInMeal({ food, onGrams, onRemove }: FoodInMealProps) {
  const [typed, setTyped] = useState<string | null>(null);
  const problemId = useId();
  const refused = typed !== null && parseGrams(typed) === null;

  function type(text: string) {
    setTyped(text);
    const grams = parseGrams(text);
    if (grams !== null) onGrams(grams);
  }

  return (
    <ItemHead
      amount={
        <UnitInput
          aria-describedby={refused ? problemId : undefined}
          aria-invalid={refused || undefined}
          aria-label={`Grams of ${food.name}`}
          autoComplete="off"
          className="w-24"
          inputMode="numeric"
          onBlur={() => !refused && setTyped(null)}
          onChange={(event) => type(event.target.value)}
          unit="g"
          value={typed ?? String(food.grams)}
        />
      }
      item={food}
      onRemove={onRemove}
      problem={
        refused && (
          <InlineProblem id={problemId} role="alert">
            {GRAMS_PROBLEM}
          </InlineProblem>
        )
      }
    />
  );
}

export function MealPanel({
  slot,
  mealPlan,
  presentation,
  onChange,
  onOpenMeal,
  onClose,
}: MealPanelProps) {
  const announceOnPage = useEditorAnnouncer();
  const drawerAnnouncement = useAnnouncement();
  const focusLater = usePendingFocus();
  const headingId = useId();
  const title = useRef<HTMLDivElement>(null);
  const items = useRef<HTMLUListElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const hasShownMeal = useRef(false);

  // Every opening passes a new slot, so pressing the open meal's cell again also brings the focus here.
  useEffect(() => {
    const returnsUnasked = !hasShownMeal.current && isFocusElsewhere();
    hasShownMeal.current = true;
    if (!returnsUnasked) title.current?.focus();
  }, [slot]);

  const meal = mealPlan.meals.find((other) => other.id === slot.mealId);
  if (!meal) return null;

  const isDrawer = presentation === "drawer";
  // A modal drawer hides the page's live region, so it speaks from its own while it is open.
  const announce = isDrawer ? drawerAnnouncement.announce : announceOnPage;
  const placed = MealFilling.itemsOf(mealPlan, slot);
  const nextEmptyMeal = MealFilling.nextEmptyAfter(mealPlan, slot);

  function remove(item: PlacedItem) {
    const next = placed[placed.indexOf(item) + 1];
    onChange((current) => MealFilling.withoutItem(current, item.id));
    focusLater(() =>
      next
        ? items.current?.querySelector<HTMLElement>(
            `[data-item-id="${next.id}"] button`,
          )
        : addButton.current,
    );
    announce(`${item.name} removed`);
  }

  function closePane() {
    cellOf(slot)?.focus();
    onClose();
  }

  return (
    <SidePanelFrame
      headingId={headingId}
      onClose={onClose}
      onDrawerCloseAutoFocus={(event) => {
        event.preventDefault();
        cellOf(slot)?.focus();
      }}
      onDrawerOpenAutoFocus={(event) => {
        event.preventDefault();
        title.current?.focus();
      }}
      presentation={presentation}
      width="wide"
    >
      {isDrawer && <AnnouncementRegion message={drawerAnnouncement.message} />}
      <div className="flex items-center justify-between gap-2 px-5 pt-5">
        <div className="min-w-0 focus:outline-none" ref={title} tabIndex={-1}>
          <SidePanelTitle
            headingId={headingId}
            presentation={presentation}
            size="display"
          >
            <span className="min-w-0 wrap-anywhere">
              {`${WEEKDAY_LABELS[slot.day]} · ${meal.name}`}
            </span>
          </SidePanelTitle>
        </div>
        {!isDrawer && (
          <Button
            aria-label="Close"
            className="-mr-1"
            onClick={closePane}
            size="icon-sm"
            variant="ghost"
          >
            <X aria-hidden="true" className="size-5" />
          </Button>
        )}
      </div>
      <div
        className="min-h-0 flex-1 overflow-y-auto px-5 pt-4 pb-5"
        key={`${slot.day} ${slot.mealId}`}
      >
        <p className="text-sm text-text-secondary tabular-nums">{meal.time}</p>
        <MealTiles macros={MealTotals.ofMeal(placed)} />
        {placed.length > 0 && (
          <ul
            aria-label="Recipes and foods"
            className="mt-6 grid gap-6"
            ref={items}
          >
            {placed.map((item) => (
              <li data-item-id={item.id} key={item.id}>
                {item.kind === "recipe" ? (
                  <RecipeInMeal onRemove={() => remove(item)} recipe={item} />
                ) : (
                  <FoodInMeal
                    food={item}
                    onGrams={(grams) =>
                      onChange((current) =>
                        MealFilling.withFoodGrams(current, item.id, grams),
                      )
                    }
                    onRemove={() => remove(item)}
                  />
                )}
              </li>
            ))}
          </ul>
        )}
        <div className="mt-6 grid gap-3">
          {placed.length < MOST_ITEMS_IN_A_MEAL ? (
            <Button ref={addButton} size="sm" width="full">
              <Plus aria-hidden="true" />
              Add recipe or food
            </Button>
          ) : (
            <p className="flex min-h-10 items-center justify-center text-center text-sm text-text-secondary">
              {`This meal is full. It holds ${MOST_ITEMS_IN_A_MEAL} items at most.`}
            </p>
          )}
          {nextEmptyMeal && (
            <Button
              onClick={() => onOpenMeal(nextEmptyMeal)}
              size="sm"
              variant="outline"
              width="full"
            >
              Next empty meal
              <ArrowRight aria-hidden="true" />
            </Button>
          )}
        </div>
      </div>
    </SidePanelFrame>
  );
}
