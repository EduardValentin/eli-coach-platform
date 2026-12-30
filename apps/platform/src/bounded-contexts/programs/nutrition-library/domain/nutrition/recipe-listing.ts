import { compareNames, nameMatchesSearch } from "./listing-names";
import type { TagFamily } from "./nutrition";

export type RecipeListingItem = {
  name: string;
  tagIds: readonly string[];
  macros: { kcal: number };
  totalMinutes: number;
};

export const RECIPE_FILTER_TAG_FAMILIES = [
  "meal-time",
  "cycle-phase",
  "dietary",
] as const satisfies readonly TagFamily[];

export type RecipeCalorieBand = "any" | "200" | "500" | "600";
export const RECIPE_CALORIE_BANDS: readonly RecipeCalorieBand[] = [
  "any",
  "200",
  "500",
  "600",
];

type RecipeSelectionInput = {
  tagIds: readonly string[];
  calorieBand: string | null;
  query: string;
};

type RecipeSelectionSnapshot = {
  tagIds: readonly string[];
  calorieBand: RecipeCalorieBand;
  query: string;
};

type FilterableTag = { id: string; family: TagFamily };

export class RecipeSelection {
  private constructor(private readonly fields: RecipeSelectionSnapshot) {}

  static none(): RecipeSelection {
    return new RecipeSelection({ tagIds: [], calorieBand: "any", query: "" });
  }

  static parse(
    input: RecipeSelectionInput,
    vocabulary: readonly FilterableTag[],
  ): RecipeSelection {
    const filterFamilies: readonly TagFamily[] = RECIPE_FILTER_TAG_FAMILIES;

    return new RecipeSelection({
      tagIds: vocabulary
        .filter(
          ({ id, family }) =>
            filterFamilies.includes(family) && input.tagIds.includes(id),
        )
        .map(({ id }) => id),
      calorieBand:
        RECIPE_CALORIE_BANDS.find((band) => band === input.calorieBand) ??
        "any",
      query: input.query,
    });
  }

  get tagIds(): readonly string[] {
    return this.fields.tagIds;
  }

  get calorieBand(): RecipeCalorieBand {
    return this.fields.calorieBand;
  }

  get query(): string {
    return this.fields.query;
  }

  isActive(): boolean {
    return (
      this.fields.tagIds.length > 0 ||
      this.fields.calorieBand !== "any" ||
      this.fields.query.trim().length > 0
    );
  }

  matches(item: RecipeListingItem): boolean {
    return (
      this.matchesSearch(item) &&
      this.matchesTags(item) &&
      this.matchesCalorieBand(item)
    );
  }

  countsByTag(
    items: readonly RecipeListingItem[],
    tagIds: readonly string[],
  ): Record<string, number> {
    const found = items.filter((item) => this.matches(item));

    return Object.fromEntries(
      tagIds.map((tagId) => [
        tagId,
        found.filter((item) => item.tagIds.includes(tagId)).length,
      ]),
    );
  }

  countsByCalorieBand(
    items: readonly RecipeListingItem[],
  ): Record<RecipeCalorieBand, number> {
    return Object.fromEntries(
      RECIPE_CALORIE_BANDS.map((band) => {
        const selection = this.withCalorieBand(band);

        return [band, items.filter((item) => selection.matches(item)).length];
      }),
    ) as Record<RecipeCalorieBand, number>;
  }

  withTagToggled(tagId: string): RecipeSelection {
    const { tagIds } = this.fields;

    return new RecipeSelection({
      ...this.fields,
      tagIds: tagIds.includes(tagId)
        ? tagIds.filter((chosen) => chosen !== tagId)
        : [...tagIds, tagId],
    });
  }

  withCalorieBand(calorieBand: RecipeCalorieBand): RecipeSelection {
    return new RecipeSelection({ ...this.fields, calorieBand });
  }

  withQuery(query: string): RecipeSelection {
    return new RecipeSelection({ ...this.fields, query });
  }

  private matchesSearch(item: RecipeListingItem): boolean {
    return nameMatchesSearch(item.name, this.fields.query);
  }

  private matchesTags(item: RecipeListingItem): boolean {
    return this.fields.tagIds.every((tagId) => item.tagIds.includes(tagId));
  }

  private matchesCalorieBand(item: RecipeListingItem): boolean {
    const { calorieBand } = this.fields;

    return calorieBand === "any" || item.macros.kcal <= Number(calorieBand);
  }
}

export type RecipeSortKey = "name" | "calories" | "time";
export const DEFAULT_RECIPE_SORT_KEY: RecipeSortKey = "name";
export const RECIPE_SORT_DEFAULT_DIRECTIONS: Record<
  RecipeSortKey,
  "asc" | "desc"
> = { name: "asc", calories: "asc", time: "asc" };

const SORT_VALUES: Record<
  Exclude<RecipeSortKey, "name">,
  (item: RecipeListingItem) => number
> = {
  calories: (item) => item.macros.kcal,
  time: (item) => item.totalMinutes,
};

export function sortRecipes<Item extends RecipeListingItem>(
  items: readonly Item[],
  sort: { key: RecipeSortKey; direction: "asc" | "desc" },
): Item[] {
  const { key } = sort;
  const factor = sort.direction === "asc" ? 1 : -1;

  return [...items].sort((one, other) =>
    key === "name"
      ? compareNames(one.name, other.name) * factor
      : (SORT_VALUES[key](one) - SORT_VALUES[key](other)) * factor ||
        compareNames(one.name, other.name),
  );
}
