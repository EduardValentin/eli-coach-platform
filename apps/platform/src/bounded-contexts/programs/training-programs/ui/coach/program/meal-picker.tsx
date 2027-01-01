import { ArrowLeft, Plus } from "lucide-react";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";

import { StepPager } from "~/shared/design-system/filters";
import { FIRST_PAGE, pageOf } from "~/shared/design-system/lib";
import { EmptyState } from "~/shared/design-system/portal";
import {
  Button,
  IconActionButton,
  InlineProblem,
  ItemVisual,
  SearchField,
  UnitInput,
} from "~/shared/design-system/primitives";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "~/shared/design-system/tabs";

import {
  FoodSelection,
  sortFoods,
} from "~/bounded-contexts/programs/nutrition-library/public/foods";
import {
  foodGlyphOf,
  recipeGlyphOf,
} from "~/bounded-contexts/programs/nutrition-library/public/nutrition-visuals";
import { RecipeSelection } from "~/bounded-contexts/programs/nutrition-library/public/recipes";
import {
  MealTotals,
  type DailyTargets,
  type Meal,
  type MealPlan,
  type MealSlot,
  type MealTimeTag,
  type PlaceableFood,
  type PlaceableNutrition,
  type PlaceableRecipe,
  type PlacedItem,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { formatCalories } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/nutrition-wording";

import { newBuilderId } from "./builder-editing";
import { OptionSelect } from "./option-select";
import {
  closestFirst,
  mealTimeTagFor,
  placedFoodFrom,
  placedRecipeFrom,
  remainingShare,
} from "./placing";
import { GRAMS_PROBLEM, parseGrams } from "./row-fields";

const ITEMS_PER_PAGE = 10;
const ALL_MEALS = { value: "all", label: "All meals" };

type ListView = { query: string; page: number };

const WHOLE_LIST: ListView = { query: "", page: FIRST_PAGE };

type PickerRowProps = {
  visual: ReactNode;
  title: string;
  facts: string;
  action: ReactNode;
};

function PickerRow({ visual, title, facts, action }: PickerRowProps) {
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)_2rem] items-center gap-3">
      <div aria-hidden="true">{visual}</div>
      <div>
        <h3 className="text-sm font-semibold wrap-anywhere text-text-primary">
          {title}
        </h3>
        <p className="text-sm text-text-secondary tabular-nums">{facts}</p>
      </div>
      {action}
    </div>
  );
}

type PagedListProps<Item> = {
  label: string;
  className?: string;
  items: readonly Item[];
  page: number;
  onPage: (page: number) => void;
  rowOf: (item: Item) => ReactNode;
};

function PagedList<Item>({
  label,
  className,
  items,
  page,
  onPage,
  rowOf,
}: PagedListProps<Item>) {
  const list = useRef<HTMLUListElement>(null);
  const shown = pageOf(items, { page, perPage: ITEMS_PER_PAGE });

  function turnTo(next: number) {
    list.current?.firstElementChild?.scrollIntoView({ block: "nearest" });
    onPage(next);
  }

  return (
    <div className="mt-4">
      <ul aria-label={label} className={className} ref={list}>
        {shown.items.map(rowOf)}
      </ul>
      <StepPager onPage={turnTo} page={shown} />
    </div>
  );
}

type EmptyListProps = {
  title: string;
  description: string;
  action: string;
  onAction: () => void;
};

function EmptyList({ title, description, action, onAction }: EmptyListProps) {
  return (
    <div className="mt-4">
      <EmptyState
        action={
          <Button onClick={onAction} size="xs" variant="outline">
            {action}
          </Button>
        }
        density="compact"
        description={description}
        title={title}
      />
    </div>
  );
}

function recipeFactsOf(recipe: PlaceableRecipe) {
  return {
    name: recipe.name,
    tagIds: recipe.tagIds,
    macros: MealTotals.ofItem(placedRecipeFrom(recipe, recipe.recipeId)),
    totalMinutes: recipe.prepMinutes + recipe.cookMinutes,
  };
}

type RecipeCardProps = { recipe: PlaceableRecipe; onAdd: () => void };

function RecipeCard({ recipe, onAdd }: RecipeCardProps) {
  const { macros, totalMinutes } = recipeFactsOf(recipe);

  return (
    <li className="rounded-control border border-border-default bg-surface-base p-2">
      <PickerRow
        action={
          <IconActionButton
            hint="Add"
            icon={Plus}
            label={`Add ${recipe.name}`}
            onClick={onAdd}
            tone="brand"
          />
        }
        facts={`${formatCalories(macros.kcal)} kcal · ${totalMinutes} min`}
        title={recipe.name}
        visual={
          <ItemVisual
            className="size-12 rounded-compact bg-brand-secondary-surface text-brand-secondary"
            icon={recipeGlyphOf(recipe.icon)}
            iconSize={24}
            name={recipe.name}
          />
        }
      />
    </li>
  );
}

type RecipePickerProps = {
  recipes: readonly PlaceableRecipe[];
  mealTimeTags: readonly MealTimeTag[];
  share: number | null;
  mealTime: string;
  onMealTime: (mealTime: string) => void;
  view: ListView;
  onView: (view: ListView) => void;
  onPlace: (item: PlacedItem) => void;
};

function RecipePicker({
  recipes,
  mealTimeTags,
  share,
  mealTime,
  onMealTime,
  view,
  onView,
  onPlace,
}: RecipePickerProps) {
  const searchField = useRef<HTMLInputElement>(null);
  const mealTimeSelect = useRef<HTMLButtonElement>(null);

  if (recipes.length === 0) {
    return (
      <EmptyState
        density="compact"
        description="Active recipes in your library appear here."
        title="No recipes yet"
      />
    );
  }

  const mealTimeTag = mealTimeTags.find(({ id }) => id === mealTime);
  const searched = RecipeSelection.none().withQuery(view.query);
  const selection = mealTimeTag
    ? searched.withTagToggled(mealTimeTag.id)
    : searched;
  const matching = closestFirst(
    recipes.filter((recipe) => selection.matches(recipeFactsOf(recipe))),
    share,
  );

  function chooseMealTime(next: string) {
    onMealTime(next);
    onView({ ...view, page: FIRST_PAGE });
  }

  return (
    <>
      <SearchField
        aria-label="Search recipes"
        onChange={(event) =>
          onView({ query: event.target.value, page: FIRST_PAGE })
        }
        placeholder="Search recipes"
        ref={searchField}
        value={view.query}
      />
      <div className="mt-3 flex items-center justify-between gap-3">
        <div className="w-36 shrink-0">
          <OptionSelect
            label="Meal time"
            onChange={chooseMealTime}
            options={[
              ALL_MEALS,
              ...mealTimeTags.map(({ id, label }) => ({ value: id, label })),
            ]}
            triggerRef={mealTimeSelect}
            value={mealTime}
          />
        </div>
        {share !== null && (
          <p className="text-right text-sm text-text-secondary tabular-nums">
            {`Closest to ${formatCalories(share)} kcal`}
          </p>
        )}
      </div>
      {matching.length > 0 && (
        <PagedList
          className="grid gap-2"
          items={matching}
          label="Recipes"
          onPage={(page) => onView({ ...view, page })}
          page={view.page}
          rowOf={(recipe) => (
            <RecipeCard
              key={recipe.recipeId}
              onAdd={() => onPlace(placedRecipeFrom(recipe, newBuilderId()))}
              recipe={recipe}
            />
          )}
        />
      )}
      {matching.length === 0 && view.query.trim() !== "" && (
        <EmptyList
          action="Clear search"
          description="Try another name or meal time."
          onAction={() => {
            onView(WHOLE_LIST);
            searchField.current?.focus();
          }}
          title="No recipes match"
        />
      )}
      {matching.length === 0 && view.query.trim() === "" && mealTimeTag && (
        <EmptyList
          action="Show all meals"
          description="None of your recipes has this meal time."
          onAction={() => {
            chooseMealTime(ALL_MEALS.value);
            mealTimeSelect.current?.focus();
          }}
          title={`No recipes for ${mealTimeTag.label}`}
        />
      )}
    </>
  );
}

type FoodFormProps = { food: PlaceableFood; onAdd: (grams: number) => void };

function FoodForm({ food, onAdd }: FoodFormProps) {
  const [typed, setTyped] = useState(String(food.defaultPortionGrams));
  const field = useRef<HTMLInputElement>(null);
  const problemId = useId();
  const grams = parseGrams(typed);

  useEffect(() => {
    field.current?.focus();
    field.current?.select();
  }, []);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (grams === null) field.current?.focus();
    else onAdd(grams);
  }

  return (
    <form
      className="mt-3 rounded-control bg-surface-brand-soft p-3"
      onSubmit={submit}
    >
      <div className="flex items-center justify-between gap-3">
        <UnitInput
          aria-describedby={grams === null ? problemId : undefined}
          aria-invalid={grams === null || undefined}
          aria-label={`Grams of ${food.name}`}
          autoComplete="off"
          className="w-24"
          inputMode="numeric"
          onChange={(event) => setTyped(event.target.value)}
          ref={field}
          unit="g"
          value={typed}
        />
        {grams !== null && (
          <p className="text-sm font-semibold text-text-primary tabular-nums">
            {`${formatCalories(
              MealTotals.ofItem(
                placedFoodFrom(food, { id: food.foodId, grams }),
              ).kcal,
            )} kcal`}
          </p>
        )}
      </div>
      {grams === null && (
        <div className="mt-1.5">
          <InlineProblem id={problemId} role="alert">
            {GRAMS_PROBLEM}
          </InlineProblem>
        </div>
      )}
      <Button className="mt-3" size="sm" type="submit" width="full">
        Add food
      </Button>
    </form>
  );
}

type FoodRowProps = {
  food: PlaceableFood;
  open: boolean;
  onToggle: () => void;
  onAdd: (grams: number) => void;
};

function FoodRow({ food, open, onToggle, onAdd }: FoodRowProps) {
  return (
    <li className="border-b border-border-subtle py-3">
      <PickerRow
        action={
          <IconActionButton
            aria-expanded={open}
            hint="Add"
            icon={Plus}
            label={`Add ${food.name}`}
            onClick={onToggle}
            tone="brand"
          />
        }
        facts={`${formatCalories(food.kcal)} kcal / 100 g`}
        title={food.name}
        visual={
          <ItemVisual
            className="size-10 rounded-compact bg-surface-muted text-brand-secondary"
            icon={foodGlyphOf(food.icon)}
            iconSize={20}
            name={food.name}
          />
        }
      />
      {open && <FoodForm food={food} onAdd={onAdd} />}
    </li>
  );
}

type FoodPickerProps = {
  foods: readonly PlaceableFood[];
  view: ListView;
  onView: (view: ListView) => void;
  onPlace: (item: PlacedItem) => void;
};

function FoodPicker({ foods, view, onView, onPlace }: FoodPickerProps) {
  const [openFoodId, setOpenFoodId] = useState<string | null>(null);
  const searchField = useRef<HTMLInputElement>(null);

  if (foods.length === 0) {
    return (
      <EmptyState
        density="compact"
        description="Active foods in your library appear here."
        title="No foods yet"
      />
    );
  }

  const selection = FoodSelection.none().withQuery(view.query);
  const matching = sortFoods(
    foods.filter((food) => selection.matches(food)),
    { key: "name", direction: "asc" },
  );

  // A form left open on a hidden row would take the focus when the row returns.
  function changeView(next: ListView) {
    setOpenFoodId(null);
    onView(next);
  }

  return (
    <>
      <SearchField
        aria-label="Search foods"
        onChange={(event) =>
          changeView({ query: event.target.value, page: FIRST_PAGE })
        }
        placeholder="Search foods"
        ref={searchField}
        value={view.query}
      />
      {matching.length > 0 ? (
        <PagedList
          items={matching}
          label="Foods"
          onPage={(page) => changeView({ ...view, page })}
          page={view.page}
          rowOf={(food) => (
            <FoodRow
              food={food}
              key={food.foodId}
              onAdd={(grams) =>
                onPlace(placedFoodFrom(food, { id: newBuilderId(), grams }))
              }
              onToggle={() =>
                setOpenFoodId(openFoodId === food.foodId ? null : food.foodId)
              }
              open={openFoodId === food.foodId}
            />
          )}
        />
      ) : (
        <EmptyList
          action="Clear search"
          description="Try another name."
          onAction={() => {
            changeView(WHOLE_LIST);
            searchField.current?.focus();
          }}
          title="No foods match"
        />
      )}
    </>
  );
}

type MealPickerProps = {
  slot: MealSlot;
  meal: Meal;
  mealPlan: MealPlan;
  dailyTargets: DailyTargets | undefined;
  nutritionLibrary: PlaceableNutrition;
  onPlace: (item: PlacedItem) => void;
  /** Absent while the meal holds nothing to go back to. */
  onBack: (() => void) | undefined;
};

export function MealPicker({
  slot,
  meal,
  mealPlan,
  dailyTargets,
  nutritionLibrary,
  onPlace,
  onBack,
}: MealPickerProps) {
  const { foods, recipes, mealTimeTags } = nutritionLibrary;
  const [mealTime, setMealTime] = useState(
    () => mealTimeTagFor(meal.name, mealTimeTags)?.id ?? ALL_MEALS.value,
  );
  const [recipeView, setRecipeView] = useState(WHOLE_LIST);
  const [foodView, setFoodView] = useState(WHOLE_LIST);

  return (
    <>
      {onBack && (
        <Button
          className="mb-2 -ml-3"
          onClick={onBack}
          size="sm"
          variant="ghost"
        >
          <ArrowLeft aria-hidden="true" />
          Back to meal
        </Button>
      )}
      <Tabs className="gap-3" defaultValue="recipes" variant="segmented">
        <TabsList aria-label="What to add" className="w-full">
          <TabsTrigger className="flex-1 basis-0" value="recipes">
            Recipes
          </TabsTrigger>
          <TabsTrigger className="flex-1 basis-0" value="foods">
            Foods
          </TabsTrigger>
        </TabsList>
        <TabsContent value="recipes">
          <RecipePicker
            mealTime={mealTime}
            mealTimeTags={mealTimeTags}
            onMealTime={setMealTime}
            onPlace={onPlace}
            onView={setRecipeView}
            recipes={recipes}
            share={remainingShare(mealPlan, slot.day, dailyTargets)}
            view={recipeView}
          />
        </TabsContent>
        <TabsContent value="foods">
          <FoodPicker
            foods={foods}
            onPlace={onPlace}
            onView={setFoodView}
            view={foodView}
          />
        </TabsContent>
      </Tabs>
    </>
  );
}
