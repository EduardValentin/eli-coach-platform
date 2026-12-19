import type { ReactNode } from "react";

import type { SetSpec } from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { cn, DOCUMENT_NOTE_CLASS } from "~/shared/design-system/lib";

import {
  DOCUMENT_CELL_CLASS,
  QUIET_INK_CLASS,
  TABLE_CELL_CLASS,
  TABLE_HEAD_CLASS,
} from "./day-layout";
import { useDocumentWording } from "./document-wording";
import { formatRange, numberedSets } from "./program-view";
import { RirValue } from "./rir-value";
import { SetMark } from "./set-mark";
import { GROUP_BRACKET_CLASS } from "./superset-group";

export const WARM_UP_RIR_MARK = "–";

const HEAD_CLASS = cn(TABLE_HEAD_CLASS, "text-left");
const CELL_CLASS = cn(TABLE_CELL_CLASS, "text-base");
const SET_COLUMN_CLASS = "w-12";
const WEIGHT_COLUMN_CLASS = "w-22 text-right";
const QUIET_CLASS = cn(QUIET_INK_CLASS, "font-normal");

/** 160px alone, so a strength day's RIR pills and a cardio day's effort pills stand on one line. */
const RIR_COLUMN_CLASS: Record<WeightColumn, string> = {
  shown: "w-18",
  none: "w-40",
};

type WeightColumn = "shown" | "none";

type SetRowsSize = "viewer" | "document";
type SetGroup = "single" | "superset";

type SizeClasses = {
  row: string | undefined;
  cell: string;
  laterCell: string;
  setCell: string;
  repsCell: string;
  rirCell: (weight: WeightColumn) => string;
  weightCell: string;
  quiet: string;
  unit: string;
  warmUpNote: string;
};

const SIZE_CLASSES: Record<SetRowsSize, SizeClasses> = {
  viewer: {
    row: "border-t border-border-subtle",
    cell: CELL_CLASS,
    laterCell: "",
    setCell: SET_COLUMN_CLASS,
    repsCell: "pr-3 whitespace-nowrap",
    rirCell: (weight) => RIR_COLUMN_CLASS[weight],
    weightCell: WEIGHT_COLUMN_CLASS,
    quiet: QUIET_CLASS,
    unit: "ml-1 text-sm font-normal text-text-secondary",
    warmUpNote: "ml-2 text-sm font-normal",
  },
  document: {
    row: undefined,
    cell: cn(
      DOCUMENT_CELL_CLASS,
      "px-1.5 py-0 text-document-table whitespace-nowrap tabular-nums",
    ),
    laterCell: "border-t border-t-border-subtle",
    setCell: "",
    repsCell: "",
    rirCell: () => "",
    weightCell: "",
    quiet: "font-normal text-text-secondary",
    unit: cn(DOCUMENT_NOTE_CLASS, "ml-[0.3em] font-normal"),
    warmUpNote: "ml-1.5 text-document-note font-normal",
  },
};

const RIR_SIZE = { viewer: "numeral", document: "inline" } as const;

function Weight({ set, classes }: { set: SetSpec; classes: SizeClasses }) {
  const { numbers, sets } = useDocumentWording();
  if (set.weightKg !== undefined) {
    return (
      <>
        {numbers.decimal(set.weightKg)}{" "}
        <span className={classes.quiet}>kg</span>
      </>
    );
  }
  if (set.kind === "working") return null;

  return <span className={classes.quiet}>{sets.lighter}</span>;
}

function Rir({ set, size }: { set: SetSpec; size: SetRowsSize }) {
  const { sets } = useDocumentWording();
  if (set.kind === "working") {
    return <RirValue rir={set.rir} size={RIR_SIZE[size]} />;
  }

  return (
    <>
      <span aria-hidden="true" className="text-text-secondary">
        {WARM_UP_RIR_MARK}
      </span>
      <span className="sr-only">{sets.noRir}</span>
    </>
  );
}

type SetRowsProps = {
  sets: readonly SetSpec[];
  weight: WeightColumn;
  size?: SetRowsSize;
  group?: SetGroup;
  exerciseName?: string;
  unit?: string;
  trailing?: ReactNode;
};

/** A set per row; `trailing` is a cell appended to each, warm-up sets included. */
export function SetRows({
  sets,
  weight,
  size = "viewer",
  group = "single",
  exerciseName,
  unit,
  trailing,
}: SetRowsProps) {
  const classes = SIZE_CLASSES[size];
  const wording = useDocumentWording();

  return numberedSets(sets).map(({ set, number }, index) => {
    const working = set.kind === "working";
    const cell = cn(classes.cell, index > 0 && classes.laterCell);

    return (
      <tr className={classes.row} key={index}>
        <th
          className={cn(cell, classes.setCell, "text-left font-normal", {
            [GROUP_BRACKET_CLASS]: group === "superset",
          })}
          scope="row"
        >
          {exerciseName && (
            <span className="sr-only">{`${exerciseName}, `}</span>
          )}
          <SetMark kind={set.kind} number={number} size={size} />
        </th>
        <td
          className={cn(cell, classes.repsCell, {
            "font-semibold text-text-primary": working,
            "font-medium text-set-warm-up": !working,
          })}
        >
          {formatRange(set.reps)}
          {unit && <span className={classes.unit}>{unit}</span>}
          {!working && (
            <>
              <span className="sr-only">, </span>
              <span className={classes.warmUpNote}>{wording.sets.warmUp}</span>
            </>
          )}
        </td>
        <td className={cn(cell, classes.rirCell(weight))}>
          <Rir set={set} size={size} />
        </td>
        {weight === "shown" && (
          <td
            className={cn(
              cell,
              classes.weightCell,
              "font-semibold text-text-primary",
            )}
          >
            <Weight classes={classes} set={set} />
          </td>
        )}
        {trailing}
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
        <SetRows sets={sets} unit={unit} weight={weight} />
      </tbody>
    </table>
  );
}
