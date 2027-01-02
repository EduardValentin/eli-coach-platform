import { Plus } from "lucide-react";
import { useRef, useState } from "react";

import { cn, FIRST_PAGE, WIDGET_TITLE_CLASS } from "~/shared/design-system/lib";
import { EmptyState } from "~/shared/design-system/portal";
import {
  Button,
  IconActionButton,
  InlineWarning,
  ItemVisual,
  SearchField,
} from "~/shared/design-system/primitives";

import { recipeGlyphOf } from "~/bounded-contexts/programs/nutrition-library/public/nutrition-visuals";
import { RecipeSelection } from "~/bounded-contexts/programs/nutrition-library/public/recipes";
import {
  MealFilling,
  MealTotals,
  MOST_ALTERNATIVES,
  RecipeSafety,
  type Meal,
  type PlaceableNutrition,
  type PlaceableRecipe,
  type PlacedAlternative,
  type PlacedRecipe,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { formatCalories } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/nutrition-wording";

import {
  reasonLinesOf,
  safetyOf,
  signedCalories,
  type AlternativesList,
  type MealPanelClient,
} from "./alternatives";
import { newBuilderId } from "./builder-editing";
import { EmptyList, PagedList, PickerRow } from "./meal-picker-parts";
import {
  closestFirst,
  mealTimeTagFor,
  placedRecipeFrom,
  recipeFactsOf,
} from "./placing";
import { usePendingFocus } from "./use-pending-focus";

type AlternativeRowProps = {
  recipe: PlaceableRecipe;
  originalCalories: number;
  reasons: readonly string[];
  added: boolean;
  /** Absent when the recipe cannot be added. */
  onAdd: (() => void) | undefined;
};

function AlternativeRow({
  recipe,
  originalCalories,
  reasons,
  added,
  onAdd,
}: AlternativeRowProps) {
  const { kcal } = recipeFactsOf(recipe).macros;

  return (
    <li
      className="border-b border-border-subtle py-3"
      data-recipe-id={recipe.recipeId}
    >
      <PickerRow
        action={
          <>
            {added && <p className="text-md text-text-primary">Added</p>}
            {onAdd && (
              <IconActionButton
                hint="Add"
                icon={Plus}
                label={`Add ${recipe.name} as an alternative`}
                onClick={onAdd}
                tone="brand"
              />
            )}
          </>
        }
        facts={
          <span className="flex flex-wrap gap-x-3">
            <span>{`${formatCalories(kcal)} kcal`}</span>
            <span>{signedCalories(kcal - originalCalories)}</span>
          </span>
        }
        title={recipe.name}
        visual={
          <ItemVisual
            className="size-10 rounded-compact bg-surface-muted text-brand-secondary"
            icon={recipeGlyphOf(recipe.icon)}
            iconSize={20}
            name={recipe.name}
          />
        }
      />
      {reasons.length > 0 && (
        <div className="mt-1.5 grid gap-1">
          {reasons.map((reason) => (
            <InlineWarning key={reason}>{reason}</InlineWarning>
          ))}
        </div>
      )}
    </li>
  );
}

export type MealAlternativesProps = {
  original: PlacedRecipe;
  meal: Meal;
  list: AlternativesList;
  nutritionLibrary: PlaceableNutrition;
  client: MealPanelClient;
  onList: (list: AlternativesList) => void;
  onAdd: (alternative: PlacedAlternative) => void;
  onDone: () => void;
};

export function MealAlternatives({
  original,
  meal,
  list,
  nutritionLibrary,
  client,
  onList,
  onAdd,
  onDone,
}: MealAlternativesProps) {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(FIRST_PAGE);
  const view = useRef<HTMLDivElement>(null);
  const searchField = useRef<HTMLInputElement>(null);
  const doneButton = useRef<HTMLButtonElement>(null);
  const focusLater = usePendingFocus();

  const originalCalories = MealTotals.ofItem(original).kcal;
  const addedRecipeIds = MealFilling.alternativesOf(original).map(
    ({ recipeId }) => recipeId,
  );
  const full = addedRecipeIds.length >= MOST_ALTERNATIVES;
  const recipes = nutritionLibrary.recipes.filter(
    ({ recipeId }) => recipeId !== original.recipeId,
  );
  const mealTimeTag = mealTimeTagFor(meal.name, nutritionLibrary.mealTimeTags);
  const forMeal = mealTimeTag ? ` for ${meal.name.trim().toLowerCase()}` : "";
  const ofMeal = mealTimeTag
    ? recipes.filter(({ tagIds }) => tagIds.includes(mealTimeTag.id))
    : recipes;
  const originalInLibrary = nutritionLibrary.recipes.find(
    ({ recipeId }) => recipeId === original.recipeId,
  );
  const originalIsForMeal =
    mealTimeTag !== undefined &&
    originalInLibrary?.tagIds.includes(mealTimeTag.id) === true;
  const noneForMeal = originalIsForMeal
    ? `None of your other recipes is${forMeal}.`
    : `None of your recipes is${forMeal}.`;

  const searching = query.trim() !== "";
  const suggesting = list === "suggested" && !searching;
  const heading = suggesting ? `Suggested${forMeal}` : "All recipes";
  const shown = closestFirst(
    suggesting
      ? ofMeal.filter((recipe) =>
          RecipeSafety.isSafe(safetyOf(recipe, client.allergens)),
        )
      : recipes.filter((recipe) =>
          RecipeSelection.none()
            .withQuery(query)
            .matches(recipeFactsOf(recipe)),
        ),
    originalCalories,
  );

  function search(text: string) {
    setQuery(text);
    setPage(FIRST_PAGE);
  }

  function add(recipe: PlaceableRecipe) {
    onAdd(placedRecipeFrom(recipe, newBuilderId()));
    focusLater(
      () =>
        view.current?.querySelector<HTMLElement>(
          `[data-recipe-id="${recipe.recipeId}"] ~ li button`,
        ) ?? doneButton.current,
    );
  }

  function rowOf(recipe: PlaceableRecipe) {
    const reasons = reasonLinesOf(safetyOf(recipe, client.allergens));
    const added = addedRecipeIds.includes(recipe.recipeId);
    const canBeAdded = !added && !full && reasons.length === 0;

    return (
      <AlternativeRow
        added={added}
        key={recipe.recipeId}
        onAdd={canBeAdded ? () => add(recipe) : undefined}
        originalCalories={originalCalories}
        reasons={reasons}
        recipe={recipe}
      />
    );
  }

  return (
    <div ref={view}>
      <h3 className="text-md font-semibold wrap-anywhere text-text-primary">
        {original.name}
      </h3>
      <p className="text-sm text-text-secondary tabular-nums">
        {`${meal.name} · ${formatCalories(originalCalories)} kcal`}
      </p>
      {client.allergens.status === "not-asked" && (
        <div className="mt-3">
          <InlineWarning>
            {`${client.firstName} hasn't been asked about allergies yet, so recipes aren't checked against them.`}
          </InlineWarning>
        </div>
      )}
      {recipes.length === 0 ? (
        <div className="mt-4">
          <EmptyState
            density="compact"
            description="Active recipes in your library appear here."
            title={
              originalInLibrary ? "No other recipes yet" : "No recipes yet"
            }
          />
        </div>
      ) : (
        <SearchField
          aria-label="Search recipes"
          className="mt-4"
          onChange={(event) => search(event.target.value)}
          placeholder="Search recipes"
          ref={searchField}
          value={query}
        />
      )}
      {shown.length > 0 && (
        <>
          <h3 className={cn(WIDGET_TITLE_CLASS, "mt-5")}>{heading}</h3>
          {full && (
            <p className="mt-1 text-sm text-text-secondary">
              {`A recipe holds ${MOST_ALTERNATIVES} alternatives at most.`}
            </p>
          )}
          <PagedList
            className="mt-1"
            items={shown}
            label={heading}
            onPage={setPage}
            page={page}
            rowOf={rowOf}
          />
        </>
      )}
      {recipes.length > 0 && shown.length === 0 && searching && (
        <EmptyList
          action="Clear search"
          description="Try another name."
          onAction={() => {
            search("");
            searchField.current?.focus();
          }}
          title="No recipes match"
        />
      )}
      {recipes.length > 0 && shown.length === 0 && suggesting && (
        <EmptyList
          action="Show all recipes"
          description={
            ofMeal.length > 0
              ? `None of your recipes${forMeal} is safe for ${client.firstName}.`
              : noneForMeal
          }
          onAction={() => {
            onList("all");
            searchField.current?.focus();
          }}
          title="Nothing fits"
        />
      )}
      <Button
        className="mt-4"
        onClick={onDone}
        ref={doneButton}
        size="sm"
        width="full"
      >
        Done
      </Button>
    </div>
  );
}
