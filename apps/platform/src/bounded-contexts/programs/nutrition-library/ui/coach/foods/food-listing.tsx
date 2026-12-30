import {
  ListingToolbar,
  ListPager,
  NoMatches,
} from "~/shared/design-system/filters";
import {
  headerSort,
  pageOf,
  setParamUnlessDefault,
  useTypedSearchText,
  type SortChoice,
} from "~/shared/design-system/lib";
import { EmptyState } from "~/shared/design-system/portal";
import { MultiSelect, SearchField } from "~/shared/design-system/primitives";
import { Utensils } from "lucide-react";
import type { ReactNode } from "react";
import { useLocation } from "react-router";

import {
  FOOD_CATEGORIES,
  FoodSelection,
  sortFoods,
  type FoodSortKey,
  type FoodView,
  type NutritionTagView,
} from "~/bounded-contexts/programs/nutrition-library/public/foods";
import type { SwapGroupView } from "~/bounded-contexts/programs/nutrition-library/public/swap-groups";
import {
  libraryReturnState,
  type LibraryReturnState,
} from "~/bounded-contexts/programs/nutrition-library/ui/coach/nutrition/library-address";
import { useListingAddress } from "~/bounded-contexts/programs/nutrition-library/ui/shared/use-listing-address";

import { CATEGORY_LABELS } from "./food-form";
import {
  FOOD_FILTER_PARAMS,
  FOOD_LISTING_PARAMS,
  FOOD_SORT_RULE,
  FOODS_PER_PAGE,
} from "./food-listing-params";
import { FoodTable } from "./food-table";

const NO_SELECTION = FoodSelection.none();

type FoodListingProps = {
  foods: readonly FoodView[];
  swapGroups: readonly SwapGroupView[];
  tags: readonly NutritionTagView[];
  view: ReactNode;
};

type FoodListingControls = {
  chooseSelection: (next: FoodSelection) => void;
  chooseSortKey: (key: FoodSortKey) => void;
  clearFilters: () => void;
  page: number;
  pathForPage: (page: number) => string;
  returnState: LibraryReturnState;
  searchText: string;
  selection: FoodSelection;
  sort: SortChoice<FoodSortKey>;
  typeSearch: (text: string) => void;
};

export function FoodListing({
  foods,
  swapGroups,
  tags,
  view,
}: FoodListingProps) {
  const listing = useFoodListingParams();
  const { selection, sort } = listing;
  const matching = sortFoods(
    foods.filter((food) => selection.matches(food)),
    sort,
  );
  const listPage = pageOf(matching, {
    page: listing.page,
    perPage: FOODS_PER_PAGE,
  });

  return (
    <div className="flex flex-col gap-2">
      <ListingToolbar
        filters={
          <MultiSelect
            counts={selection.countsByCategory(foods)}
            label="Category"
            labels={CATEGORY_LABELS}
            onToggle={(category) =>
              listing.chooseSelection(selection.withCategoryToggled(category))
            }
            options={FOOD_CATEGORIES}
            selected={selection.categories}
          />
        }
        search={
          <SearchField
            aria-label="Search foods"
            className="w-full sm:w-72"
            onChange={(event) => listing.typeSearch(event.target.value)}
            placeholder="Search by name"
            value={listing.searchText}
          />
        }
        view={view}
      />

      <FoodTable
        emptyMessage={
          foods.length === 0 ? (
            <EmptyState
              description="Foods you add appear here."
              icon={Utensils}
              title="No foods yet"
            />
          ) : (
            <NoMatches
              onClearFilters={listing.clearFilters}
              title="No foods match"
            />
          )
        }
        foods={listPage.items}
        onSort={listing.chooseSortKey}
        returnState={listing.returnState}
        sort={sort}
        swapGroups={swapGroups}
        tags={tags}
      />
      {listPage.pageCount > 1 && (
        <ListPager pathForPage={listing.pathForPage} view={listPage} />
      )}
    </div>
  );
}

function useFoodListingParams(): FoodListingControls {
  const { search } = useLocation();
  const { reviseFromFirstPage, searchParams, ...address } = useListingAddress({
    filterParams: FOOD_FILTER_PARAMS,
    listingParams: FOOD_LISTING_PARAMS,
    sortRule: FOOD_SORT_RULE,
  });
  const selection = FoodSelection.parse({
    categories: (searchParams.get(FOOD_LISTING_PARAMS.categories) ?? "").split(
      ",",
    ),
    query: searchParams.get(FOOD_LISTING_PARAMS.query) ?? "",
  });

  const chooseSelection = (next: FoodSelection) =>
    reviseFromFirstPage((params) => {
      setParamUnlessDefault(params, FOOD_LISTING_PARAMS.categories, {
        defaultValue: NO_SELECTION.categories.join(","),
        value: next.categories.join(","),
      });
      setParamUnlessDefault(params, FOOD_LISTING_PARAMS.query, {
        defaultValue: NO_SELECTION.query,
        value: next.query,
      });
    });

  const typedSearch = useTypedSearchText(selection.query, (query) =>
    chooseSelection(selection.withQuery(query)),
  );

  return {
    chooseSelection,
    chooseSortKey: (key) =>
      address.writeSort(headerSort(FOOD_SORT_RULE, address.sort, key)),
    clearFilters: address.clearFilters,
    page: address.page,
    pathForPage: address.pathForPage,
    returnState: libraryReturnState(search),
    searchText: typedSearch.text,
    selection,
    sort: address.sort,
    typeSearch: typedSearch.type,
  };
}
