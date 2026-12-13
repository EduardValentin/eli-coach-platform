import {
  BLOCK_TYPE_LABELS,
  type Block,
  type PlaceRefusal,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { weeksText } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/plan-weeks";

const PLACE_REFUSAL_CODES: ReadonlySet<string> = new Set<PlaceRefusal["code"]>([
  "started-block-missing",
  "started-block-out-of-place",
  "ended-block-length-changed",
  "block-shorter-than-weeks-run",
]);

export function isPlaceRefusal<Refusal extends { code: string }>(
  refusal: Refusal,
): refusal is Refusal & PlaceRefusal {
  return PLACE_REFUSAL_CODES.has(refusal.code);
}

/** Names the block by its type: the draft block's, or the published one's when the draft no longer holds it. */
export function placeRefusalMessage(
  refusal: PlaceRefusal,
  blocks: readonly Block[],
): string | null {
  if (refusal.code === "started-block-missing") {
    return `${BLOCK_TYPE_LABELS[refusal.type]} has started and is missing from this draft`;
  }
  const block = blocks.find((other) => other.id === refusal.blockId);
  if (!block) return null;
  const name = BLOCK_TYPE_LABELS[block.type];

  switch (refusal.code) {
    case "started-block-out-of-place":
      return `${name} has started, so it stays block ${refusal.place}`;
    case "ended-block-length-changed":
      return `${name} ended at ${weeksText(refusal.weeks)}. Its length cannot change.`;
    case "block-shorter-than-weeks-run":
      return `${name} has already run ${weeksText(refusal.weeksRun)}`;
  }
}

export function blockIdOf(refusal: PlaceRefusal): string | null {
  return "blockId" in refusal ? refusal.blockId : null;
}

export function placeRefusalMessages(
  refusals: readonly PlaceRefusal[],
  blocks: readonly Block[],
): string[] {
  return refusals.flatMap(
    (refusal) => placeRefusalMessage(refusal, blocks) ?? [],
  );
}

export function refusesLength(refusals: readonly PlaceRefusal[]): boolean {
  return refusals.some(
    (refusal) => refusal.code === "block-shorter-than-weeks-run",
  );
}

type TypeDescription = {
  typeProblemId: string | undefined;
  rowProblemsId: string | undefined;
  lengthRefused: boolean;
};

export function typeDescribedBy({
  typeProblemId,
  rowProblemsId,
  lengthRefused,
}: TypeDescription): string | undefined {
  if (typeProblemId !== undefined) return typeProblemId;

  return lengthRefused ? undefined : rowProblemsId;
}
