import type { SwapGroup } from "./swap-group";
import type { SwapGroupLibraryPort } from "./swap-group-library-port";

export type ListSwapGroupsResult = {
  status: "listed";
  swapGroups: SwapGroup[];
};

type ListSwapGroupsUseCaseOptions = {
  swapGroupLibraryPort: Pick<SwapGroupLibraryPort, "list">;
};

export class ListSwapGroupsUseCase {
  constructor(private readonly options: ListSwapGroupsUseCaseOptions) {}

  async execute(ownerAccountId: string): Promise<ListSwapGroupsResult> {
    const swapGroups =
      await this.options.swapGroupLibraryPort.list(ownerAccountId);

    return { status: "listed", swapGroups };
  }
}
