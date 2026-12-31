import { ArrowRight, Copy, Minus, Plus, X } from "lucide-react";
import { useId, useRef, useState, type ReactNode, type RefObject } from "react";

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
  type Meal,
  type MealPlan,
  type MealSlot,
  type PlaceableNutrition,
  type PlacedFood,
  type PlacedIngredient,
  type PlacedItem,
  type PlacedRecipe,
  type Weekday,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import {
  SidePanelFrame,
  SidePanelTitle,
  type SidePanelPresentation,
} from "~/bounded-contexts/programs/training-programs/ui/shared/side-panel/side-panel-frame";

import { newBuilderId } from "./builder-editing";
import { CopyDays } from "./copy-days";
import {
  CopyWording,
  type CopySource,
  type OpenMealPanel,
} from "./copy-wording";
import {
  AnnouncementRegion,
  useAnnouncement,
  useEditorAnnouncer,
  type Announce,
} from "./editor-announcer";
import { MealPicker } from "./meal-picker";
import { MealTotals, type Macros } from "./meal-totals";
import { GRAMS_PROBLEM, parseGrams } from "./row-fields";
import { formatCalories } from "./target-figures";
import { usePendingFocus } from "./use-pending-focus";

type MealPanelProps = {
  open: OpenMealPanel;
  mealPlan: MealPlan;
  dailyTargets: DailyTargets | undefined;
  nutritionLibrary: PlaceableNutrition;
  presentation: SidePanelPresentation;
  /** Takes the focus when a meal or a copy is opened, or a meal's view changes. */
  titleRef: RefObject<HTMLDivElement | null>;
  onChange: (update: (current: MealPlan) => MealPlan) => void;
  onOpenMeal: (slot: MealSlot) => void;
  onOpenCopy: (source: CopySource) => void;
  onClose: () => void;
};

function cellOf({ day, mealId }: MealSlot): HTMLElement | null {
  return document.querySelector<HTMLElement>(
    `[data-meal-cell][data-day="${day}"][data-meal-id="${mealId}"]`,
  );
}

/** Where the panel was opened from, which takes the focus back when it closes. */
function openerOf(open: OpenMealPanel): HTMLElement | null {
  if (open.kind === "meal") return cellOf(open.slot);
  if (open.source.kind === "meal") return cellOf(open.source.slot);

  return document.querySelector<HTMLElement>(
    `[data-copy-day="${open.source.day}"]`,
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

type MealContentProps = {
  placed: readonly PlacedItem[];
  time: string;
  onChange: MealPanelProps["onChange"];
  onAdd: () => void;
  onCopy: () => void;
  announce: Announce;
};

function MealContent({
  placed,
  time,
  onChange,
  onAdd,
  onCopy,
  announce,
}: MealContentProps) {
  const focusLater = usePendingFocus();
  const items = useRef<HTMLUListElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);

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

  return (
    <>
      <div className="-mt-2 flex min-h-10 items-center justify-between gap-3">
        <p className="text-sm text-text-secondary tabular-nums">{time}</p>
        {placed.length > 0 && (
          <Button
            className="-mr-3"
            onClick={onCopy}
            size="sm"
            variant="ghost-brand"
          >
            <Copy aria-hidden="true" size={16} />
            Copy meal
          </Button>
        )}
      </div>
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
      <div className="mt-6">
        {placed.length < MOST_ITEMS_IN_A_MEAL ? (
          <Button onClick={onAdd} ref={addButton} size="sm" width="full">
            <Plus aria-hidden="true" />
            Add recipe or food
          </Button>
        ) : (
          <p className="flex min-h-10 items-center justify-center text-center text-sm text-text-secondary">
            {`This meal is full. It holds ${MOST_ITEMS_IN_A_MEAL} items at most.`}
          </p>
        )}
      </div>
    </>
  );
}

type MealBodyProps = Omit<
  MealPanelProps,
  "open" | "presentation" | "onClose"
> & {
  slot: MealSlot;
  meal: Meal;
  announce: Announce;
};

function MealBody({
  slot,
  meal,
  mealPlan,
  dailyTargets,
  nutritionLibrary,
  titleRef,
  onChange,
  onOpenMeal,
  onOpenCopy,
  announce,
}: MealBodyProps) {
  const placed = MealFilling.itemsOf(mealPlan, slot);
  const nextEmptyMeal = MealFilling.nextEmptyAfter(mealPlan, slot);
  const [view, setView] = useState<"meal" | "picker">(
    placed.length === 0 ? "picker" : "meal",
  );

  function show(next: typeof view) {
    setView(next);
    titleRef.current?.focus();
  }

  function place(item: PlacedItem) {
    onChange((current) => MealFilling.withItem(current, slot, item));
    show("meal");
    announce(`${item.name} added`);
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-4 pb-5" key={view}>
      {view === "picker" ? (
        <MealPicker
          dailyTargets={dailyTargets}
          meal={meal}
          mealPlan={mealPlan}
          nutritionLibrary={nutritionLibrary}
          onBack={placed.length > 0 ? () => show("meal") : undefined}
          onPlace={place}
          slot={slot}
        />
      ) : (
        <MealContent
          announce={announce}
          onAdd={() => show("picker")}
          onChange={onChange}
          onCopy={() => onOpenCopy({ kind: "meal", slot })}
          placed={placed}
          time={meal.time}
        />
      )}
      {nextEmptyMeal && (
        <Button
          className={cn({
            "mt-6": view === "picker",
            "mt-3": view === "meal",
          })}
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
  );
}

export function MealPanel({
  open,
  mealPlan,
  dailyTargets,
  nutritionLibrary,
  presentation,
  titleRef,
  onChange,
  onOpenMeal,
  onOpenCopy,
  onClose,
}: MealPanelProps) {
  const announceOnPage = useEditorAnnouncer();
  const drawerAnnouncement = useAnnouncement();
  const headingId = useId();
  const isDrawer = presentation === "drawer";
  // A modal drawer hides the page's live region, so it speaks from its own while it is open.
  const announce = isDrawer ? drawerAnnouncement.announce : announceOnPage;

  function close() {
    if (!isDrawer) openerOf(open)?.focus();
    onClose();
  }

  function copyTo(source: CopySource, days: readonly Weekday[]) {
    const copy = { days, newId: newBuilderId };
    const copied = new CopyWording(mealPlan, source).copied(days);
    onChange((current) =>
      source.kind === "meal"
        ? MealFilling.withMealCopied(current, source.slot, copy)
        : MealFilling.withDayCopied(current, source.day, copy),
    );
    close();
    // The drawer is gone by the time this is heard, so the page says it.
    announceOnPage(copied);
  }

  function content(): { title: string; body: ReactNode } | null {
    if (open.kind === "copy") {
      const { source } = open;

      return {
        title: new CopyWording(mealPlan, source).title(),
        body: (
          <CopyDays
            key={
              source.kind === "meal"
                ? `copy ${source.slot.day} ${source.slot.mealId}`
                : `copy ${source.day}`
            }
            mealPlan={mealPlan}
            onCopy={(days) => copyTo(source, days)}
            source={source}
          />
        ),
      };
    }

    const { slot } = open;
    const meal = mealPlan.meals.find((other) => other.id === slot.mealId);
    if (!meal) return null;

    return {
      title: `${WEEKDAY_LABELS[slot.day]} · ${meal.name}`,
      body: (
        <MealBody
          announce={announce}
          dailyTargets={dailyTargets}
          key={`${slot.day} ${slot.mealId}`}
          meal={meal}
          mealPlan={mealPlan}
          nutritionLibrary={nutritionLibrary}
          onChange={onChange}
          onOpenCopy={onOpenCopy}
          onOpenMeal={onOpenMeal}
          slot={slot}
          titleRef={titleRef}
        />
      ),
    };
  }

  const shown = content();
  if (!shown) return null;

  return (
    <SidePanelFrame
      headingId={headingId}
      onClose={onClose}
      onDrawerCloseAutoFocus={(event) => {
        event.preventDefault();
        openerOf(open)?.focus();
      }}
      onDrawerOpenAutoFocus={(event) => {
        event.preventDefault();
        titleRef.current?.focus();
      }}
      presentation={presentation}
      width="wide"
    >
      {isDrawer && <AnnouncementRegion message={drawerAnnouncement.message} />}
      <div className="flex items-center justify-between gap-2 px-5 pt-5">
        <div
          className="min-w-0 focus:outline-none"
          ref={titleRef}
          tabIndex={-1}
        >
          <SidePanelTitle
            headingId={headingId}
            presentation={presentation}
            size="display"
          >
            <span className="min-w-0 wrap-anywhere">{shown.title}</span>
          </SidePanelTitle>
        </div>
        {!isDrawer && (
          <Button
            aria-label="Close"
            className="-mr-1"
            onClick={close}
            size="icon-sm"
            variant="ghost"
          >
            <X aria-hidden="true" className="size-5" />
          </Button>
        )}
      </div>
      {shown.body}
    </SidePanelFrame>
  );
}
