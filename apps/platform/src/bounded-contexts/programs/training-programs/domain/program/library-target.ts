import type { Slot } from "./vocabulary";

/** What the library panel adds to when the coach opened it from a place in a session. */
export type LibraryTarget =
  | { kind: "slot"; sessionId: string; slot: Slot }
  | { kind: "warm-up"; sessionId: string }
  | { kind: "cool-down"; sessionId: string }
  | { kind: "substitution"; sessionId: string; rowId: string }
  | { kind: "cardio-exercise"; sessionId: string; segmentId: string }
  | { kind: "rounds-item"; sessionId: string; segmentId: string };

export type CardioLibraryTarget = Extract<
  LibraryTarget,
  { kind: "cardio-exercise" | "rounds-item" }
>;

export function isCardioTarget(
  target: LibraryTarget | null,
): target is CardioLibraryTarget {
  return target?.kind === "cardio-exercise" || target?.kind === "rounds-item";
}
