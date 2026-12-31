import type { FoodSnapshot } from "./food";
import { compareNames, nameMatchesSearch } from "./listing-names";
import { FOOD_CATEGORIES, type FoodCategory } from "./nutrition";

export type FoodListingItem = Pick<
  FoodSnapshot,
  "name" | "kcal" | "protein" | "carb" | "fat"
> & { category: string };

type FoodSelectionInput = {
  categories: readonly string[];
  query: string;
};

type FoodSelectionSnapshot = {
  categories: readonly FoodCategory[];
  query: string;
};

export class FoodSelection {
  private constructor(private readonly fields: FoodSelectionSnapshot) {}

  static none(): FoodSelection {
    return new FoodSelection({ categories: [], query: "" });
  }

  static parse(input: FoodSelectionInput): FoodSelection {
    return new FoodSelection({
      categories: FOOD_CATEGORIES.filter((category) =>
        input.categories.includes(category),
      ),
      query: input.query,
    });
  }

  get categories(): readonly FoodCategory[] {
    return this.fields.categories;
  }

  get query(): string {
    return this.fields.query;
  }

  isActive(): boolean {
    return (
      this.fields.categories.length > 0 || this.fields.query.trim().length > 0
    );
  }

  matches(item: FoodListingItem): boolean {
    return this.matchesSearch(item) && this.matchesCategories(item);
  }

  countsByCategory(
    items: readonly FoodListingItem[],
  ): Record<FoodCategory, number> {
    const found = items.filter((item) => this.matchesSearch(item));

    return Object.fromEntries(
      FOOD_CATEGORIES.map((category) => [
        category,
        found.filter((item) => item.category === category).length,
      ]),
    ) as Record<FoodCategory, number>;
  }

  withCategoryToggled(category: FoodCategory): FoodSelection {
    const { categories, query } = this.fields;

    return FoodSelection.parse({
      categories: categories.includes(category)
        ? categories.filter((chosen) => chosen !== category)
        : [...categories, category],
      query,
    });
  }

  withQuery(query: string): FoodSelection {
    return new FoodSelection({ ...this.fields, query });
  }

  private matchesSearch(item: FoodListingItem): boolean {
    return nameMatchesSearch(item.name, this.fields.query);
  }

  private matchesCategories(item: FoodListingItem): boolean {
    return (
      this.fields.categories.length === 0 ||
      this.fields.categories.some((category) => category === item.category)
    );
  }
}

export type FoodSortKey = "name" | "kcal" | "protein" | "carb" | "fat";
export const DEFAULT_FOOD_SORT_KEY: FoodSortKey = "name";
export const FOOD_SORT_DEFAULT_DIRECTIONS: Record<FoodSortKey, "asc" | "desc"> =
  { name: "asc", kcal: "asc", protein: "asc", carb: "asc", fat: "asc" };

export function sortFoods<Item extends FoodListingItem>(
  items: readonly Item[],
  sort: { key: FoodSortKey; direction: "asc" | "desc" },
): Item[] {
  const { key } = sort;
  const factor = sort.direction === "asc" ? 1 : -1;

  return [...items].sort((one, other) =>
    key === "name"
      ? compareNames(one.name, other.name) * factor
      : (one[key] - other[key]) * factor || compareNames(one.name, other.name),
  );
}
