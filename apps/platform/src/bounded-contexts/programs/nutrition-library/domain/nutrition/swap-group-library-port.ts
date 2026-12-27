import type { SwapGroup } from "./swap-group";

export type SwapGroupAddition = "added" | "name-taken";

export type SwapGroupReplacement = "replaced" | "name-taken" | "missing";

export type SwapGroupRemoval = "removed" | "missing";

export type SwapGroupReference = {
  ownerAccountId: string;
  swapGroupId: string;
};

export interface SwapGroupLibraryPort {
  /** Her groups by name, A to Z, each holding only its active foods. */
  list(ownerAccountId: string): Promise<SwapGroup[]>;
  add(swapGroup: SwapGroup): Promise<SwapGroupAddition>;
  replace(swapGroup: SwapGroup): Promise<SwapGroupReplacement>;
  remove(reference: SwapGroupReference): Promise<SwapGroupRemoval>;
}
