import type { SetSpec } from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { cn, LABEL_CLASS } from "~/shared/design-system/lib";

import { formatRange } from "./program-view";
import { RirValue } from "./rir-value";

/** The name column beside a 27rem table column from the `@3xl` container up. */
export const TABLE_BESIDE_CLASS = "@3xl:grid-cols-[minmax(0,1fr)_27rem]";

export const TABLE_HEAD_CLASS = cn(LABEL_CLASS, "py-1.5");

export const TABLE_CELL_CLASS = "h-11 p-0 align-middle @3xl:h-12";

const WARM_UP_RIR_MARK = "–";

const HEAD_CLASS = cn(TABLE_HEAD_CLASS, "text-left");
const CELL_CLASS = cn(TABLE_CELL_CLASS, "text-base");
const SET_COLUMN_CLASS = "w-12";
const WEIGHT_COLUMN_CLASS = "w-22 text-right";
const QUIET_CLASS = "text-sm font-normal text-text-secondary";

/** 160px alone, so a strength day's RIR pills and a cardio day's effort pills stand on one line. */
const RIR_COLUMN_CLASS: Record<WeightColumn, string> = {
  shown: "w-18",
  none: "w-40",
};

type WeightColumn = "shown" | "none";

type SetKind = SetSpec["kind"];

/** Each set with its number among the sets of its kind: warm-up sets and working sets count apart. */
function numberedSets(
  sets: readonly SetSpec[],
): { set: SetSpec; number: number }[] {
  const counts: Record<SetKind, number> = { working: 0, "warm-up": 0 };

  return sets.map((set) => {
    counts[set.kind] += 1;

    return { set, number: counts[set.kind] };
  });
}

function SetMark({ kind, number }: { kind: SetKind; number: number }) {
  const warmUp = kind === "warm-up";

  return (
    <>
      <span
        aria-hidden="true"
        className={cn(
          "inline-flex size-7 shrink-0 items-center justify-center rounded-full border border-control-border-soft text-sm font-semibold tabular-nums",
          {
            "border-dashed text-set-warm-up": warmUp,
            "text-text-primary": !warmUp,
          },
        )}
      >
        {warmUp ? "W" : number}
      </span>
      <span className="sr-only">
        {warmUp ? `Warm-up set ${number}` : `Set ${number}`}
      </span>
    </>
  );
}

function Weight({ set }: { set: SetSpec }) {
  if (set.weightKg !== undefined) {
    return (
      <>
        {set.weightKg} <span className={QUIET_CLASS}>kg</span>
      </>
    );
  }
  if (set.kind === "working") return null;

  return <span className={QUIET_CLASS}>lighter</span>;
}

function Rir({ set }: { set: SetSpec }) {
  if (set.kind === "working") return <RirValue rir={set.rir} size="numeral" />;

  return (
    <>
      <span aria-hidden="true" className="text-text-secondary">
        {WARM_UP_RIR_MARK}
      </span>
      <span className="sr-only">none</span>
    </>
  );
}

type SetRowsProps = {
  sets: readonly SetSpec[];
  weight: WeightColumn;
  exerciseName: string;
  unit: string;
};

function SetRows({ sets, weight, exerciseName, unit }: SetRowsProps) {
  return numberedSets(sets).map(({ set, number }, index) => {
    const working = set.kind === "working";

    return (
      <tr
        className="border-t border-border-subtle"
        data-parity="set-row"
        key={index}
      >
        <th
          className={cn(CELL_CLASS, SET_COLUMN_CLASS, "text-left font-normal")}
          scope="row"
        >
          <span className="sr-only">{`${exerciseName}, `}</span>
          <SetMark kind={set.kind} number={number} />
        </th>
        <td
          className={cn(CELL_CLASS, "pr-3 whitespace-nowrap", {
            "font-semibold text-text-primary": working,
            "font-medium text-set-warm-up": !working,
          })}
        >
          {formatRange(set.reps)}
          {unit && (
            <span className="ml-1 text-sm font-normal text-text-secondary">
              {unit}
            </span>
          )}
          {!working && (
            <>
              <span className="sr-only">, </span>
              <span className="ml-2 text-sm font-normal">warm-up</span>
            </>
          )}
        </td>
        <td className={cn(CELL_CLASS, RIR_COLUMN_CLASS[weight])}>
          <Rir set={set} />
        </td>
        {weight === "shown" && (
          <td
            className={cn(
              CELL_CLASS,
              WEIGHT_COLUMN_CLASS,
              "font-semibold text-text-primary",
            )}
          >
            <Weight set={set} />
          </td>
        )}
      </tr>
    );
  });
}

type SetTableProps = {
  exerciseName: string;
  unit: string;
  sets: readonly SetSpec[];
};

/** A row's sets for the week being read, named by its exercise. */
export function SetTable({ exerciseName, unit, sets }: SetTableProps) {
  if (sets.length === 0) return null;
  const weight: WeightColumn = sets.some((set) => set.weightKg !== undefined)
    ? "shown"
    : "none";

  return (
    <table className="w-full border-collapse tabular-nums">
      <caption className="sr-only">{`Sets for ${exerciseName}`}</caption>
      <thead>
        <tr>
          <th className={cn(HEAD_CLASS, SET_COLUMN_CLASS)} scope="col">
            Set
          </th>
          <th className={HEAD_CLASS} scope="col">
            Reps
          </th>
          <th className={cn(HEAD_CLASS, RIR_COLUMN_CLASS[weight])} scope="col">
            RIR
          </th>
          {weight === "shown" && (
            <th className={cn(HEAD_CLASS, WEIGHT_COLUMN_CLASS)} scope="col">
              Weight
            </th>
          )}
        </tr>
      </thead>
      <tbody>
        <SetRows
          exerciseName={exerciseName}
          sets={sets}
          unit={unit}
          weight={weight}
        />
      </tbody>
    </table>
  );
}
