import type { ReactNode } from "react";

import {
  LAST_SET_TECHNIQUE_LABELS,
  type WeekRow,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { counted, formatRest, setsBreakdown } from "./program-view";
import { RirValue } from "./rir-value";

export type Target = { term: string; value: ReactNode };

/** A superset states its rest once, after its last exercise. */
export type RowPlace = "alone" | "in-superset";

const NO_SETS: Target = { term: "Sets", value: "None yet" };

function restOf(row: WeekRow): Target {
  return { term: "Rest", value: formatRest(row.restSeconds) };
}

/** "4 sets × 6–10 s", breaking only around the ×, so a unit never ends up alone on a line. */
function workingValue(count: number, reps: string): ReactNode {
  return (
    <span>
      <span className="whitespace-nowrap">{counted(count, "set")}</span> ×{" "}
      <span className="whitespace-nowrap">{reps}</span>
    </span>
  );
}

function workingTarget(working: number, reps: string | null): Target {
  return {
    term: "Working",
    value: reps
      ? workingValue(working, reps)
      : `${counted(working, "set")}, varied`,
  };
}

export function rowTargets(row: WeekRow, repsSuffix: string): Target[] {
  const { warmUp, working, reps, rir } = setsBreakdown(row.sets, repsSuffix);
  if (warmUp + working === 0) return [NO_SETS];

  return [
    ...(warmUp > 0 ? [{ term: "Warm-up", value: counted(warmUp, "set") }] : []),
    ...(working > 0 ? [workingTarget(working, reps)] : []),
    ...(rir ? [{ term: "RIR", value: <RirValue rir={rir} /> }] : []),
    restOf(row),
  ];
}

/** What reads beside a row's set table: its rest, unless a superset states it, its tempo and its last-set technique. */
export function rowRestAndTechnique(row: WeekRow, place: RowPlace): Target[] {
  if (row.sets.length === 0) return [NO_SETS];

  return [
    ...(place === "in-superset" ? [] : [restOf(row)]),
    ...(row.tempo ? [{ term: "Tempo", value: row.tempo }] : []),
    ...(row.lastSetTechnique === "none"
      ? []
      : [
          {
            term: "Last set",
            value: LAST_SET_TECHNIQUE_LABELS[row.lastSetTechnique],
          },
        ]),
  ];
}
