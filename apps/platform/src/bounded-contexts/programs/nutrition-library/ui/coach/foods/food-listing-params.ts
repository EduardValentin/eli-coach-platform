import {
  DEFAULT_FOOD_SORT_KEY,
  FOOD_SORT_DEFAULT_DIRECTIONS,
  type FoodSortKey,
} from "~/bounded-contexts/programs/nutrition-library/public/foods";
import type { SortRule } from "~/shared/design-system/lib";

export const FOOD_FILTER_PARAMS = {
  categories: "category",
  query: "q",
} as const;

export const FOOD_LISTING_PARAMS = {
  ...FOOD_FILTER_PARAMS,
  sort: "sort",
  direction: "dir",
  page: "page",
} as const;

export const FOOD_SORT_RULE: SortRule<FoodSortKey> = {
  defaultDirection: FOOD_SORT_DEFAULT_DIRECTIONS,
  fallback: DEFAULT_FOOD_SORT_KEY,
};

export const FOODS_PER_PAGE = 10;
