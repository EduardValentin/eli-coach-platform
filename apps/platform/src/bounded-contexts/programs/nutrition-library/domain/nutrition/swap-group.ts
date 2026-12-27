import type {
  SwapGroupDraft,
  SwapGroupDraftSnapshot,
} from "./swap-group-draft";

export type SwapGroupSnapshot = SwapGroupDraftSnapshot & {
  id: string;
  ownerAccountId: string;
  createdAt: Date;
  updatedAt: Date;
};

type AddedSwapGroupInput = {
  id: string;
  ownerAccountId: string;
  draft: SwapGroupDraft;
  at: Date;
};

export class SwapGroup {
  private constructor(private readonly snapshot: SwapGroupSnapshot) {}

  static added(input: AddedSwapGroupInput): SwapGroup {
    return new SwapGroup({
      id: input.id,
      ownerAccountId: input.ownerAccountId,
      ...input.draft.toSnapshot(),
      createdAt: input.at,
      updatedAt: input.at,
    });
  }

  static reconstitute(snapshot: SwapGroupSnapshot): SwapGroup {
    return new SwapGroup({ ...snapshot, foodIds: [...snapshot.foodIds] });
  }

  get id(): string {
    return this.snapshot.id;
  }

  get name(): string {
    return this.snapshot.name;
  }

  revised(draft: SwapGroupDraft, at: Date): SwapGroup {
    return new SwapGroup({
      ...this.snapshot,
      ...draft.toSnapshot(),
      updatedAt: at,
    });
  }

  toSnapshot(): SwapGroupSnapshot {
    return { ...this.snapshot, foodIds: [...this.snapshot.foodIds] };
  }
}
