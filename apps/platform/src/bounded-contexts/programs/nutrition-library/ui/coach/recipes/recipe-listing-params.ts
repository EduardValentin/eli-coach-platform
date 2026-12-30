import {
  DEFAULT_RECIPE_SORT_KEY,
  RECIPE_SORT_DEFAULT_DIRECTIONS,
  type RecipeSortKey,
} from "~/bounded-contexts/programs/nutrition-library/public/recipes";
import type { SortRule } from "~/shared/design-system/lib";

export const RECIPE_FILTER_PARAMS = {
  tags: "tags",
  calorieBand: "calories",
  query: "q",
} as const;

export const RECIPE_LISTING_PARAMS = {
  ...RECIPE_FILTER_PARAMS,
  sort: "sort",
  direction: "dir",
  page: "page",
} as const;

export const RECIPE_SORT_RULE: SortRule<RecipeSortKey> = {
  defaultDirection: RECIPE_SORT_DEFAULT_DIRECTIONS,
  fallback: DEFAULT_RECIPE_SORT_KEY,
};

export const RECIPES_PER_PAGE = 10;
