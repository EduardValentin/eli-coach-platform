import type { ClockPort } from "../clock-port";
import type { FoodLibraryPort } from "./food-library-port";
import type { NutritionLibraryIncidentsPort } from "./nutrition-library-incidents-port";
import { SwapGroup } from "./swap-group";
import {
  SwapGroupDraft,
  type SwapGroupDraftInput,
  type SwapGroupDraftProblems,
} from "./swap-group-draft";
import type { SwapGroupIdsPort } from "./swap-group-ids-port";
import type { SwapGroupLibraryPort } from "./swap-group-library-port";

type CreateSwapGroupCommand = {
  ownerAccountId: string;
  draft: SwapGroupDraftInput;
};

export type CreateSwapGroupResult =
  | { status: "created"; swapGroup: SwapGroup }
  | { status: "invalid"; problems: SwapGroupDraftProblems }
  | { status: "failed" };

type CreateSwapGroupUseCaseOptions = {
  swapGroupLibraryPort: Pick<SwapGroupLibraryPort, "list" | "add">;
  foodLibraryPort: Pick<FoodLibraryPort, "list">;
  swapGroupIdsPort: SwapGroupIdsPort;
  clockPort: ClockPort;
  nutritionLibraryIncidentsPort: Pick<
    NutritionLibraryIncidentsPort,
    "swapGroupSaved" | "swapGroupCreationFailed"
  >;
};

export class CreateSwapGroupUseCase {
  constructor(private readonly options: CreateSwapGroupUseCaseOptions) {}

  async execute(
    command: CreateSwapGroupCommand,
  ): Promise<CreateSwapGroupResult> {
    try {
      return await this.create(command);
    } catch (error) {
      this.options.nutritionLibraryIncidentsPort.swapGroupCreationFailed({
        error,
      });

      return { status: "failed" };
    }
  }

  private async create({
    ownerAccountId,
    draft: input,
  }: CreateSwapGroupCommand): Promise<CreateSwapGroupResult> {
    const {
      swapGroupLibraryPort,
      foodLibraryPort,
      swapGroupIdsPort,
      clockPort,
      nutritionLibraryIncidentsPort,
    } = this.options;
    const [swapGroups, foods] = await Promise.all([
      swapGroupLibraryPort.list(ownerAccountId),
      foodLibraryPort.list(ownerAccountId),
    ]);
    const draft = SwapGroupDraft.from(input, {
      otherNames: swapGroups.map(({ name }) => name),
      activeFoodIds: foods.map(({ id }) => id),
    });

    if (draft.status === "invalid") return draft;

    const swapGroup = SwapGroup.added({
      id: swapGroupIdsPort.generate(),
      ownerAccountId,
      draft: draft.draft,
      at: clockPort.now(),
    });

    if ((await swapGroupLibraryPort.add(swapGroup)) === "name-taken") {
      return { status: "invalid", problems: { name: "taken" } };
    }

    nutritionLibraryIncidentsPort.swapGroupSaved({ swapGroupId: swapGroup.id });

    return { status: "created", swapGroup };
  }
}
