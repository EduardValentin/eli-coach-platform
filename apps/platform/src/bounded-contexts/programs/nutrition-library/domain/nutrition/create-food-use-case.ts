import type { ClockPort } from "../clock-port";
import { Food } from "./food";
import {
  FoodDraft,
  type FoodDraftInput,
  type FoodDraftProblems,
} from "./food-draft";
import type { FoodIdsPort } from "./food-ids-port";
import type { FoodLibraryPort } from "./food-library-port";
import type { NutritionLibraryIncidentsPort } from "./nutrition-library-incidents-port";
import type { NutritionTagsPort } from "./nutrition-tags-port";

type CreateFoodCommand = {
  ownerAccountId: string;
  draft: FoodDraftInput;
};

export type CreateFoodResult =
  | { status: "created"; food: Food }
  | { status: "invalid"; problems: FoodDraftProblems }
  | { status: "failed" };

type CreateFoodUseCaseOptions = {
  foodLibraryPort: Pick<FoodLibraryPort, "list" | "add">;
  nutritionTagsPort: Pick<NutritionTagsPort, "list">;
  foodIdsPort: FoodIdsPort;
  clockPort: ClockPort;
  nutritionLibraryIncidentsPort: Pick<
    NutritionLibraryIncidentsPort,
    "foodCreationFailed" | "foodSaved" | "foodSaveRefused"
  >;
};

export class CreateFoodUseCase {
  constructor(private readonly options: CreateFoodUseCaseOptions) {}

  async execute(command: CreateFoodCommand): Promise<CreateFoodResult> {
    try {
      const result = await this.create(command);
      this.report(command, result);

      return result;
    } catch (error) {
      this.options.nutritionLibraryIncidentsPort.foodCreationFailed({ error });

      return { status: "failed" };
    }
  }

  private report(
    { ownerAccountId }: CreateFoodCommand,
    result: CreateFoodResult,
  ) {
    const { nutritionLibraryIncidentsPort } = this.options;

    if (result.status === "created") {
      nutritionLibraryIncidentsPort.foodSaved({
        ownerAccountId,
        foodId: result.food.id,
      });
    } else {
      nutritionLibraryIncidentsPort.foodSaveRefused({
        ownerAccountId,
        foodId: null,
      });
    }
  }

  private async create({
    ownerAccountId,
    draft: input,
  }: CreateFoodCommand): Promise<CreateFoodResult> {
    const { foodLibraryPort, nutritionTagsPort, foodIdsPort, clockPort } =
      this.options;
    const [foods, vocabulary] = await Promise.all([
      foodLibraryPort.list(ownerAccountId),
      nutritionTagsPort.list(),
    ]);
    const draft = FoodDraft.from(input, {
      otherNames: foods.map(({ name }) => name),
      knownTagIds: vocabulary.map(({ id }) => id),
    });

    if (draft.status === "invalid") return draft;

    const food = Food.added({
      id: foodIdsPort.generate(),
      ownerAccountId,
      draft: draft.draft,
      at: clockPort.now(),
    });

    if ((await foodLibraryPort.add(food)) === "name-taken") {
      return { status: "invalid", problems: { name: "taken" } };
    }

    return { status: "created", food };
  }
}
