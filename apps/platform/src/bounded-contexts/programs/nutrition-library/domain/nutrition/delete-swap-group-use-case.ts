import type { NutritionLibraryIncidentsPort } from "./nutrition-library-incidents-port";
import type {
  SwapGroupLibraryPort,
  SwapGroupReference,
} from "./swap-group-library-port";

export type DeleteSwapGroupResult =
  { status: "deleted" } | { status: "not-found" } | { status: "failed" };

type DeleteSwapGroupUseCaseOptions = {
  swapGroupLibraryPort: Pick<SwapGroupLibraryPort, "remove">;
  nutritionLibraryIncidentsPort: Pick<
    NutritionLibraryIncidentsPort,
    "swapGroupDeleted" | "swapGroupDeletionFailed"
  >;
};

export class DeleteSwapGroupUseCase {
  constructor(private readonly options: DeleteSwapGroupUseCaseOptions) {}

  async execute(reference: SwapGroupReference): Promise<DeleteSwapGroupResult> {
    const { swapGroupLibraryPort, nutritionLibraryIncidentsPort } =
      this.options;
    const { swapGroupId } = reference;

    try {
      if ((await swapGroupLibraryPort.remove(reference)) === "missing") {
        return { status: "not-found" };
      }

      nutritionLibraryIncidentsPort.swapGroupDeleted({ swapGroupId });

      return { status: "deleted" };
    } catch (error) {
      nutritionLibraryIncidentsPort.swapGroupDeletionFailed({
        swapGroupId,
        error,
      });

      return { status: "failed" };
    }
  }
}
