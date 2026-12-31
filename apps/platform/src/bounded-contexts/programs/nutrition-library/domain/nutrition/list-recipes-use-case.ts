import type { Food } from "./food";
import type { NutritionTag } from "./nutrition-tags-port";
import type { Recipe } from "./recipe";
import type { RecipeLibraryReading } from "./recipe-library-reading";

export type ListRecipesResult = {
  status: "listed";
  recipes: Recipe[];
  foods: Food[];
  tags: NutritionTag[];
};

type ListRecipesUseCaseOptions = {
  recipeLibraryReading: RecipeLibraryReading;
};

export class ListRecipesUseCase {
  constructor(private readonly options: ListRecipesUseCaseOptions) {}

  async execute(ownerAccountId: string): Promise<ListRecipesResult> {
    const { recipes, activeFoods, archivedFoods, tags } =
      await this.options.recipeLibraryReading.of(ownerAccountId);

    return {
      status: "listed",
      recipes,
      foods: [...activeFoods, ...archivedFoods],
      tags,
    };
  }
}
