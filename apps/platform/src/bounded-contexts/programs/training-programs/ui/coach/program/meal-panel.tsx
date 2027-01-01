import { ArrowRight, Copy, Lock, LockOpen, Minus, Plus, X } from "lucide-react";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type ComponentPropsWithoutRef,
  type ReactNode,
  type RefObject,
} from "react";

import { cn, WIDGET_TITLE_CLASS } from "~/shared/design-system/lib";
import {
  Button,
  IconActionButton,
  InlineProblem,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  UnitInput,
  ValueTile,
} from "~/shared/design-system/primitives";

import { MACRO_TILE_TONE } from "~/bounded-contexts/programs/nutrition-library/public/nutrition-visuals";
import {
  MealFilling,
  MealTotals,
  MOST_ITEMS_IN_A_MEAL,
  WEEKDAY_LABELS,
  type DailyTargets,
  type Macros,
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
import { capitalised } from "./capitalised";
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
import { ingredientLabel } from "./ingredient-label";
import { MealPicker } from "./meal-picker";
import {
  GRAMS_PROBLEM,
  parseGrams,
  parseServings,
  SERVINGS_PROBLEM,
} from "./row-fields";
import { formatCalories } from "./target-figures";
import { usePendingFocus } from "./use-pending-focus";

/** A food placed in a meal: on its own, or as the ingredient at a position in its recipe. */
type PlacedFoodInMeal = {
  slot: MealSlot;
  itemId: string;
  ingredientPosition: number | null;
};

type MealPanelProps = {
  open: OpenMealPanel;
  /** The placed food she is shown, which takes the focus in the title's place when the drawer opens. */
  arrival: PlacedFoodInMeal | null;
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

/** The name of the placed food in the open meal, which takes the focus when that food is what the coach is shown. */
export function placedNameOf({
  itemId,
  ingredientPosition,
}: PlacedFoodInMeal): HTMLElement | null {
  const name =
    ingredientPosition === null
      ? "[data-item-name]"
      : `[data-ingredient-name="${ingredientPosition}"]`;

  return document.querySelector<HTMLElement>(
    `[data-item-id="${itemId}"] ${name}`,
  );
}

function isIn(arrival: PlacedFoodInMeal | null, slot: MealSlot): boolean {
  return arrival?.slot.day === slot.day && arrival.slot.mealId === slot.mealId;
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
        <h3
          className={cn(WIDGET_TITLE_CLASS, "wrap-anywhere")}
          data-focus-inset
          data-focus-ring
          data-item-name
          tabIndex={-1}
        >
          {item.name}
        </h3>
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

function useTypedGrams(grams: number, onGrams: (grams: number) => void) {
  const [typed, setTyped] = useState<string | null>(null);
  const problemId = useId();
  const refused = typed !== null && parseGrams(typed) === null;

  function type(text: string) {
    setTyped(text);
    const typedGrams = parseGrams(text);
    if (typedGrams !== null) onGrams(typedGrams);
  }

  return {
    field: {
      "aria-describedby": refused ? problemId : undefined,
      "aria-invalid": refused || undefined,
      autoComplete: "off",
      inputMode: "numeric",
      onBlur: () => !refused && setTyped(null),
      onChange: (event: ChangeEvent<HTMLInputElement>) =>
        type(event.target.value),
      unit: "g",
      value: typed ?? String(grams),
    } satisfies ComponentPropsWithoutRef<typeof UnitInput>,
    problem: refused && (
      <InlineProblem id={problemId} role="alert">
        {GRAMS_PROBLEM}
      </InlineProblem>
    ),
  };
}

type IngredientLockProps = {
  name: string;
  locked: boolean;
  onToggle: () => void;
};

function IngredientLock({ name, locked, onToggle }: IngredientLockProps) {
  const Icon = locked ? Lock : LockOpen;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          aria-label={`Client can't swap ${name}`}
          aria-pressed={locked}
          className={cn({
            "text-text-primary": !locked,
            "gap-1.5 px-1 text-sm has-[>svg]:px-1 @max-[20rem]:col-span-full @max-[20rem]:row-start-2 @max-[20rem]:-ml-1 @max-[20rem]:justify-self-start":
              locked,
          })}
          onClick={onToggle}
          size={locked ? "xs" : "icon-xs"}
          variant={locked ? "ghost-brand" : "ghost"}
          weight={locked ? "semibold" : "medium"}
        >
          <Icon aria-hidden="true" />
          {locked && "Client can't swap"}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{locked ? "Unlock" : "Lock"}</TooltipContent>
    </Tooltip>
  );
}

type IngredientRowProps = {
  ingredient: PlacedIngredient;
  position: number;
  label: string;
  onGrams: (grams: number) => void;
  onToggleLock: () => void;
};

function IngredientRow({
  ingredient: { name, method, grams, locked = false },
  position,
  label,
  onGrams,
  onToggleLock,
}: IngredientRowProps) {
  const { field, problem } = useTypedGrams(grams, onGrams);

  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-2 border-b border-border-subtle py-1 text-sm has-[[data-ingredient-name]:focus]:bg-surface-brand-soft">
      <span
        className={cn("wrap-anywhere text-text-primary", {
          "@max-[20rem]:col-span-2": locked,
        })}
        data-focus-inset
        data-focus-ring
        data-ingredient-name={position}
        tabIndex={-1}
      >
        {name}
        <span className={cn("text-text-secondary", { block: locked })}>
          {locked ? capitalised(method) : ` · ${method}`}
        </span>
      </span>
      <IngredientLock locked={locked} name={label} onToggle={onToggleLock} />
      <UnitInput {...field} aria-label={`Grams of ${label}`} className="w-20" />
      {problem && <div className="col-span-full mt-1.5 pb-1.5">{problem}</div>}
    </li>
  );
}

function servingsUnit(servings: number) {
  return servings === 1 ? "serving" : "servings";
}

/**
 * A problem that appears between a press and its release moves the page, and the
 * click misses. Mouse events, not pointer events: a touch takes focus away in its
 * emulated mousedown.
 */
function useOnceClickLands() {
  const mousePressed = useRef(false);
  const waiting = useRef<(() => void) | null>(null);

  useEffect(() => {
    const notePress = (event: MouseEvent) => {
      if (event.button === 0) mousePressed.current = true;
    };
    const noteRelease = () => {
      mousePressed.current = false;
      if (waiting.current) window.setTimeout(waiting.current, 0);
      waiting.current = null;
    };
    window.addEventListener("mousedown", notePress, true);
    window.addEventListener("mouseup", noteRelease, true);

    return () => {
      window.removeEventListener("mousedown", notePress, true);
      window.removeEventListener("mouseup", noteRelease, true);
    };
  }, []);

  return (action: () => void) => {
    if (mousePressed.current) waiting.current = action;
    else action();
  };
}

type RecipeInMealProps = {
  recipe: PlacedRecipe;
  onChange: MealPanelProps["onChange"];
  onRemove: () => void;
  announce: Announce;
};

function RecipeInMeal({
  recipe,
  onChange,
  onRemove,
  announce,
}: RecipeInMealProps) {
  const [atFocus, setAtFocus] = useState(recipe);
  const [typed, setTyped] = useState<string | null>(null);
  const [explained, setExplained] = useState(false);
  const onceClickLands = useOnceClickLands();
  const problemId = useId();
  const servings = MealFilling.servingsOf(recipe);
  const [servingsBeforeEdit, setServingsBeforeEdit] = useState(servings);

  function enter() {
    setAtFocus(recipe);
    const correctsInvalidText = typed !== null;
    if (!correctsInvalidText) setServingsBeforeEdit(servings);
  }

  function type(text: string) {
    setTyped(text);
    const typedServings = parseServings(text);
    if (typedServings === null) return;
    setExplained(false);
    onChange((current) =>
      MealFilling.withRecipe(
        current,
        MealFilling.scaledTo(atFocus, typedServings),
      ),
    );
  }

  function leave() {
    if (typed !== null && parseServings(typed) === null) {
      onceClickLands(() => setExplained(true));
      return;
    }
    setTyped(null);
    if (servings === servingsBeforeEdit) return;
    const calories = formatCalories(MealTotals.ofItem(recipe).kcal);
    announce(
      `${recipe.name}: ${servings} ${servingsUnit(servings)}, ${calories} kcal`,
    );
  }

  function toggleLock({ locked }: PlacedIngredient, position: number) {
    const place = { itemId: recipe.id, position };
    onChange((current) =>
      locked
        ? MealFilling.withIngredientUnlocked(current, place)
        : MealFilling.withIngredientLocked(current, place),
    );
  }

  return (
    <>
      <ItemHead
        amount={
          <UnitInput
            aria-describedby={explained ? problemId : undefined}
            aria-invalid={explained || undefined}
            aria-label={`Servings of ${recipe.name}`}
            autoComplete="off"
            className="w-34"
            inputMode="decimal"
            onBlur={leave}
            onChange={(event) => type(event.target.value)}
            onFocus={enter}
            unit={servingsUnit(servings)}
            value={typed ?? String(servings)}
          />
        }
        item={recipe}
        onRemove={onRemove}
        problem={
          explained && (
            <InlineProblem id={problemId} role="alert">
              {SERVINGS_PROBLEM}
            </InlineProblem>
          )
        }
      />
      {recipe.ingredients.length > 0 && (
        <ul
          aria-label={`Ingredients of ${recipe.name}`}
          className="@container mt-2"
        >
          {recipe.ingredients.map((ingredient, position) => (
            <IngredientRow
              ingredient={ingredient}
              key={position}
              label={ingredientLabel(
                {
                  name: ingredient.name,
                  method: MealFilling.methodTellingApart(ingredient, recipe),
                },
                recipe.name,
              )}
              onGrams={(grams) =>
                onChange((current) =>
                  MealFilling.withIngredientGrams(
                    current,
                    { itemId: recipe.id, position },
                    grams,
                  ),
                )
              }
              onToggleLock={() => toggleLock(ingredient, position)}
              position={position}
            />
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
  const { field, problem } = useTypedGrams(food.grams, onGrams);

  return (
    <ItemHead
      amount={
        <UnitInput
          {...field}
          aria-label={`Grams of ${food.name}`}
          className="w-24"
        />
      }
      item={food}
      onRemove={onRemove}
      problem={problem}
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
            <li
              className="-m-2 rounded-field p-2 has-[[data-item-name]:focus]:bg-surface-brand-soft"
              data-item-id={item.id}
              key={item.id}
            >
              {item.kind === "recipe" ? (
                <RecipeInMeal
                  announce={announce}
                  onChange={onChange}
                  onRemove={() => remove(item)}
                  recipe={item}
                />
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
  arrival,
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
  const [shownArrival, setShownArrival] = useState(arrival);
  if (arrival !== shownArrival) {
    setShownArrival(arrival);
    if (isIn(arrival, slot)) setView("meal");
  }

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
  arrival,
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
          arrival={arrival}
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
        const placedName = arrival && placedNameOf(arrival);
        (placedName ?? titleRef.current)?.focus();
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
