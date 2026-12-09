import type { SegmentKind } from "~/bounded-contexts/programs/training-programs/public/program-editing";

export const SEGMENT_KIND_LABELS: Record<SegmentKind, string> = {
  steady: "Steady",
  rounds: "Intervals",
};
export const REST_BETWEEN_ROUNDS_LABEL = "Rest between rounds";
export const NO_EXERCISES_TEXT = "No exercises yet";
