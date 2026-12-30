import {
  CountedSelect,
  ListingToolbar,
  ListPager,
  SortControl,
  type SortOption,
} from "~/shared/design-system/filters";
import {
  pageOf,
  setParamUnlessDefault,
  useTypedSearchText,
  type SortChoice,
} from "~/shared/design-system/lib";
import { EmptyState, NoMatches } from "~/shared/design-system/portal";
import { MultiSelect, SearchField } from "~/shared/design-system/primitives";
import { ChefHat } from "lucide-react";
import { useRef, type ReactNode } from "react";
import { useLocation } from "react-router";

import type { NutritionTagView } from "~/bounded-contexts/programs/nutrition-library/public/foods";
import {
  RECIPE_CALORIE_BANDS,
  RECIPE_FILTER_TAG_FAMILIES,
  RECIPE_SORT_DEFAULT_DIRECTIONS,
  RecipeSelection,
  sortRecipes,
  type RecipeCalorieBand,
  type RecipeCardView,
  type RecipeSortKey,
} from "~/bounded-contexts/programs/nutrition-library/public/recipes";
import {
  libraryReturnState,
  type LibraryReturnState,
} from "~/bounded-contexts/programs/nutrition-library/ui/coach/nutrition/library-address";
import { TAG_FAMILY_LABELS } from "~/bounded-contexts/programs/nutrition-library/ui/shared/tag-pill";
import { useListingAddress } from "~/bounded-contexts/programs/nutrition-library/ui/shared/use-listing-address";

import { RecipeGrid } from "./recipe-grid";
import {
  RECIPE_FILTER_PARAMS,
  RECIPE_LISTING_PARAMS,
  RECIPE_SORT_RULE,
  RECIPES_PER_PAGE,
} from "./recipe-listing-params";

const NO_SELECTION = RecipeSelection.none();

const CALORIE_BAND_LABELS: Readonly<Record<RecipeCalorieBand, string>> = {
  any: "Any calories",
  "200": "Up to 200 kcal",
  "500": "Up to 500 kcal",
  "600": "Up to 600 kcal",
};

const SORT_OPTIONS: readonly SortOption<RecipeSortKey>[] = [
  {
    defaultDirection: RECIPE_SORT_DEFAULT_DIRECTIONS.name,
    directionLabels: { asc: "A to Z", desc: "Z to A" },
    key: "name",
    label: "Name",
    order: "alphabetical",
  },
  {
    defaultDirection: RECIPE_SORT_DEFAULT_DIRECTIONS.calories,
    directionLabels: { asc: "Lowest first", desc: "Highest first" },
    key: "calories",
    label: "Calories",
    order: "numeric",
  },
  {
    defaultDirection: RECIPE_SORT_DEFAULT_DIRECTIONS.time,
    directionLabels: { asc: "Quickest first", desc: "Longest first" },
    key: "time",
    label: "Total time",
    order: "numeric",
  },
];

type RecipeListingProps = {
  recipes: readonly RecipeCardView[];
  tags: readonly NutritionTagView[];
  view: ReactNode;
};

type ReviseSelection = (current: RecipeSelection) => RecipeSelection;

type RecipeListingControls = {
  chooseSort: (next: SortChoice<RecipeSortKey>) => void;
  clearFilters: () => void;
  page: number;
  pathForPage: (page: number) => string;
  returnState: LibraryReturnState;
  reviseSelection: (revise: ReviseSelection) => void;
  searchText: string;
  selection: RecipeSelection;
  sort: SortChoice<RecipeSortKey>;
  typeSearch: (text: string) => void;
};

export function RecipeListing({ recipes, tags, view }: RecipeListingProps) {
  const listing = useRecipeListingParams(tags);
  const { selection, sort } = listing;
  const searchField = useRef<HTMLInputElement>(null);
  const matching = sortRecipes(
    recipes.filter((recipe) => selection.matches(recipe)),
    sort,
  );
  const listPage = pageOf(matching, {
    page: listing.page,
    perPage: RECIPES_PER_PAGE,
  });

  const clearFilters = () => {
    listing.clearFilters();
    searchField.current?.focus();
  };

  return (
    <div className="flex flex-col gap-2">
      <ListingToolbar
        filters={
          <>
            <TagFilters
              onRevise={listing.reviseSelection}
              recipes={recipes}
              selection={selection}
              tags={tags}
            />
            <CountedSelect
              counts={selection.countsByCalorieBand(recipes)}
              label="Calories"
              labels={CALORIE_BAND_LABELS}
              onChoose={(band) =>
                listing.reviseSelection((current) =>
                  current.withCalorieBand(band),
                )
              }
              options={RECIPE_CALORIE_BANDS}
              value={selection.calorieBand}
              width="fluid"
            />
          </>
        }
        search={
          <>
            <SearchField
              aria-label="Search recipes"
              className="w-full sm:w-72 md:w-64"
              onChange={(event) => listing.typeSearch(event.target.value)}
              placeholder="Search by name"
              ref={searchField}
              value={listing.searchText}
            />
            <SortControl
              className="sm:w-72 md:w-64"
              onChange={listing.chooseSort}
              options={SORT_OPTIONS}
              sort={sort}
            />
          </>
        }
        view={view}
      />

      {recipes.length === 0 && (
        <EmptyState
          description="Recipes you build appear here."
          icon={ChefHat}
          title="No recipes yet"
        />
      )}
      {recipes.length > 0 && matching.length === 0 && (
        <NoMatches onClearFilters={clearFilters} title="No recipes match" />
      )}
      {matching.length > 0 && (
        <RecipeGrid
          recipes={listPage.items}
          returnState={listing.returnState}
          tags={tags}
        />
      )}
      {listPage.pageCount > 1 && (
        <ListPager pathForPage={listing.pathForPage} view={listPage} />
      )}
    </div>
  );
}

type TagFiltersProps = {
  onRevise: (revise: ReviseSelection) => void;
  recipes: readonly RecipeCardView[];
  selection: RecipeSelection;
  tags: readonly NutritionTagView[];
};

function TagFilters({ onRevise, recipes, selection, tags }: TagFiltersProps) {
  const labels = Object.fromEntries(tags.map(({ id, label }) => [id, label]));
  const counts = selection.countsByTag(
    recipes,
    tags.map(({ id }) => id),
  );

  return RECIPE_FILTER_TAG_FAMILIES.map((family) => {
    const familyTagIds = tags
      .filter((tag) => tag.family === family)
      .map(({ id }) => id);

    return (
      <MultiSelect
        counts={counts}
        key={family}
        label={TAG_FAMILY_LABELS[family]}
        labels={labels}
        onToggle={(tagId) =>
          onRevise((current) => current.withTagToggled(tagId))
        }
        options={familyTagIds}
        selected={familyTagIds.filter((id) => selection.tagIds.includes(id))}
      />
    );
  });
}

function selectionOf(
  params: URLSearchParams,
  tags: readonly NutritionTagView[],
): RecipeSelection {
  return RecipeSelection.parse(
    {
      calorieBand: params.get(RECIPE_LISTING_PARAMS.calorieBand),
      query: params.get(RECIPE_LISTING_PARAMS.query) ?? "",
      tagIds: (params.get(RECIPE_LISTING_PARAMS.tags) ?? "").split(","),
    },
    tags,
  );
}

function useRecipeListingParams(
  tags: readonly NutritionTagView[],
): RecipeListingControls {
  const { search } = useLocation();
  const { reviseFromFirstPage, searchParams, ...address } = useListingAddress({
    filterParams: RECIPE_FILTER_PARAMS,
    listingParams: RECIPE_LISTING_PARAMS,
    sortRule: RECIPE_SORT_RULE,
  });
  const selection = selectionOf(searchParams, tags);

  const reviseSelection = (revise: ReviseSelection) =>
    reviseFromFirstPage((params) => {
      const next = revise(selectionOf(params, tags));

      setParamUnlessDefault(params, RECIPE_LISTING_PARAMS.tags, {
        defaultValue: NO_SELECTION.tagIds.join(","),
        value: tags
          .map(({ id }) => id)
          .filter((id) => next.tagIds.includes(id))
          .join(","),
      });
      setParamUnlessDefault(params, RECIPE_LISTING_PARAMS.calorieBand, {
        defaultValue: NO_SELECTION.calorieBand,
        value: next.calorieBand,
      });
      setParamUnlessDefault(params, RECIPE_LISTING_PARAMS.query, {
        defaultValue: NO_SELECTION.query,
        value: next.query,
      });
    });

  const typedSearch = useTypedSearchText(selection.query, (query) =>
    reviseSelection((current) => current.withQuery(query)),
  );

  return {
    chooseSort: address.writeSort,
    clearFilters: address.clearFilters,
    page: address.page,
    pathForPage: address.pathForPage,
    returnState: libraryReturnState(search),
    reviseSelection,
    searchText: typedSearch.text,
    selection,
    sort: address.sort,
    typeSearch: typedSearch.type,
  };
}
