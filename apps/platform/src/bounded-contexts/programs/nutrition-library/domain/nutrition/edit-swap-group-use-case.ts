import type { ClockPort } from "../clock-port";
import type { FoodLibraryPort } from "./food-library-port";
import type { NutritionLibraryIncidentsPort } from "./nutrition-library-incidents-port";
import type { SwapGroup } from "./swap-group";
import {
  SwapGroupDraft,
  type SwapGroupDraftInput,
  type SwapGroupDraftProblems,
} from "./swap-group-draft";
import type {
  SwapGroupLibraryPort,
  SwapGroupReference,
} from "./swap-group-library-port";

type EditSwapGroupCommand = SwapGroupReference & {
  draft: SwapGroupDraftInput;
};

export type EditSwapGroupResult =
  | { status: "edited"; swapGroup: SwapGroup }
  | { status: "invalid"; problems: SwapGroupDraftProblems }
  | { status: "not-found" }
  | { status: "failed" };

type EditSwapGroupUseCaseOptions = {
  swapGroupLibraryPort: Pick<SwapGroupLibraryPort, "list" | "replace">;
  foodLibraryPort: Pick<FoodLibraryPort, "list">;
  clockPort: ClockPort;
  nutritionLibraryIncidentsPort: Pick<
    NutritionLibraryIncidentsPort,
    "swapGroupSaved" | "swapGroupEditFailed"
  >;
};

export class EditSwapGroupUseCase {
  constructor(private readonly options: EditSwapGroupUseCaseOptions) {}

  async execute(command: EditSwapGroupCommand): Promise<EditSwapGroupResult> {
    try {
      return await this.edit(command);
    } catch (error) {
      this.options.nutritionLibraryIncidentsPort.swapGroupEditFailed({
        swapGroupId: command.swapGroupId,
        error,
      });

      return { status: "failed" };
    }
  }

  private async edit({
    ownerAccountId,
    swapGroupId,
    draft: input,
  }: EditSwapGroupCommand): Promise<EditSwapGroupResult> {
    const {
      swapGroupLibraryPort,
      foodLibraryPort,
      clockPort,
      nutritionLibraryIncidentsPort,
    } = this.options;
    const [swapGroups, foods] = await Promise.all([
      swapGroupLibraryPort.list(ownerAccountId),
      foodLibraryPort.list(ownerAccountId),
    ]);
    const swapGroup = swapGroups.find(({ id }) => id === swapGroupId);

    if (!swapGroup) return { status: "not-found" };

    const draft = SwapGroupDraft.from(input, {
      otherNames: swapGroups
        .filter(({ id }) => id !== swapGroupId)
        .map(({ name }) => name),
      activeFoodIds: foods.map(({ id }) => id),
    });

    if (draft.status === "invalid") return draft;

    const edited = swapGroup.revised(draft.draft, clockPort.now());
    const replacement = await swapGroupLibraryPort.replace(edited);

    if (replacement === "missing") return { status: "not-found" };
    if (replacement === "name-taken") {
      return { status: "invalid", problems: { name: "taken" } };
    }

    nutritionLibraryIncidentsPort.swapGroupSaved({ swapGroupId });

    return { status: "edited", swapGroup: edited };
  }
}
