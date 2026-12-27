import { MAX_SWAP_GROUP_NAME_LENGTH } from "./nutrition";

export type SwapGroupDraftInput = {
  name: string;
  foodIds: readonly string[];
};

export type SwapGroupDraftSnapshot = {
  name: string;
  foodIds: string[];
};

export type SwapGroupDraftProblems = {
  name?: "missing" | "too-long" | "taken";
  foodIds?: "unknown";
};

type SwapGroupDraftContext = {
  otherNames: readonly string[];
  activeFoodIds: readonly string[];
};

type SwapGroupDraftResult =
  | { status: "valid"; draft: SwapGroupDraft }
  | { status: "invalid"; problems: SwapGroupDraftProblems };

export class SwapGroupDraft {
  private constructor(private readonly snapshot: SwapGroupDraftSnapshot) {}

  static from(
    input: SwapGroupDraftInput,
    context: SwapGroupDraftContext,
  ): SwapGroupDraftResult {
    const draft = new SwapGroupDraft({
      name: input.name.trim(),
      foodIds: [...new Set(input.foodIds)],
    });
    const problems = draft.problemsIn(context);

    if (Object.keys(problems).length > 0) {
      return { status: "invalid", problems };
    }

    return { status: "valid", draft };
  }

  toSnapshot(): SwapGroupDraftSnapshot {
    return { ...this.snapshot, foodIds: [...this.snapshot.foodIds] };
  }

  private problemsIn(context: SwapGroupDraftContext): SwapGroupDraftProblems {
    const name = this.nameProblemAmong(context.otherNames);
    const activeFoodIds = new Set(context.activeFoodIds);
    const unknownFood = this.snapshot.foodIds.some(
      (foodId) => !activeFoodIds.has(foodId),
    );

    return {
      ...(name && { name }),
      ...(unknownFood && { foodIds: "unknown" }),
    };
  }

  private nameProblemAmong(
    otherNames: readonly string[],
  ): SwapGroupDraftProblems["name"] {
    if (this.snapshot.name.length === 0) return "missing";
    if (this.snapshot.name.length > MAX_SWAP_GROUP_NAME_LENGTH) {
      return "too-long";
    }
    if (this.isNameAmong(otherNames)) return "taken";

    return undefined;
  }

  private isNameAmong(otherNames: readonly string[]): boolean {
    const comparable = this.snapshot.name.toLowerCase();

    return otherNames.some(
      (otherName) => otherName.trim().toLowerCase() === comparable,
    );
  }
}
