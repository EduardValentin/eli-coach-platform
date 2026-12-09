import { CornerDownRight } from "lucide-react";
import type { ReactNode } from "react";

import type {
  CardioIntensity,
  SegmentKind,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { cn } from "~/shared/design-system/lib";

import { IntensityValue } from "./intensity-value";
import { counted } from "./program-view";
import { TABLE_CELL_CLASS, TABLE_HEAD_CLASS } from "./set-table";

export const SEGMENT_KIND_LABELS: Record<SegmentKind, string> = {
  steady: "Steady",
  rounds: "Intervals",
};
export const REST_BETWEEN_ROUNDS_LABEL = "Rest between rounds";
export const NO_EXERCISES_TEXT = "No exercises yet";

export type SegmentRow =
  | { kind: "steady"; key: string; time: ReactNode; intensity: CardioIntensity }
  | {
      kind: "rounds";
      key: string;
      rounds: number;
      total: string;
      intensity: CardioIntensity;
    }
  | { kind: "work"; key: string; name: ReactNode; time: ReactNode }
  | { kind: "easy"; key: string; time: ReactNode }
  | { kind: "empty"; key: string }
  | { kind: "rest"; key: string; time: ReactNode };

export type SegmentHeads = "shown" | "hidden";

/** `wide` on a phone when the day holds Moderate, the widest intensity word. */
export type EffortColumn = "narrow" | "wide";

const EFFORT_COLUMN_CLASS: Record<EffortColumn, string> = {
  narrow: "w-14 @3xl:w-40",
  wide: "w-22 @3xl:w-40",
};

const TIME_COLUMN_CLASS = "w-19 pr-3 text-right @3xl:w-22";
const TIME_CLASS =
  "text-base font-semibold whitespace-nowrap text-text-primary tabular-nums";
const QUIET_INK = "text-sm text-text-secondary";
const INNER_NAME_CLASS = "text-left font-medium text-text-primary";
const INNER_LEAD_CLASS =
  "relative pl-[1.6em] text-base before:absolute before:bottom-0 before:left-[0.55em] before:w-0.5 before:bg-text-primary";

type SegmentTableProps = {
  caption: string;
  rows: readonly SegmentRow[];
  layout: { heads: SegmentHeads; effort: EffortColumn };
};

type InnerRow = Extract<
  SegmentRow,
  { kind: "work" | "easy" | "empty" | "rest" }
>;
type GroupEdge = { first: boolean; last: boolean };
type CellPlace = "lead" | "end";
type Columns = { effort: string | null };

function isInner(row: SegmentRow): row is InnerRow {
  return (
    row.kind === "work" ||
    row.kind === "easy" ||
    row.kind === "empty" ||
    row.kind === "rest"
  );
}

export function ThenLabel() {
  return (
    <span className={cn("inline-flex items-center gap-1.5", QUIET_INK)}>
      <CornerDownRight aria-hidden="true" className="size-4" />
      then
    </span>
  );
}

/** An easy stretch between exercises: its time, then "easy" in the quiet ink. */
export function EasyTime({ time }: { time: ReactNode }) {
  return (
    <>
      {time} <span className={cn("font-normal", QUIET_INK)}>easy</span>
    </>
  );
}

/** The inner steps of an interval block share one tinted, rounded group. */
function innerCellClass(edge: GroupEdge, place: CellPlace): string {
  return cn("bg-surface-subtle", {
    "border-t border-border-subtle": !edge.first,
    [INNER_LEAD_CLASS]: place === "lead",
    "before:top-0": place === "lead" && edge.first,
    "before:-top-px": place === "lead" && !edge.first,
    "rounded-tl-field": place === "lead" && edge.first,
    "rounded-bl-field": place === "lead" && edge.last,
    "rounded-tr-field": place === "end" && edge.first,
    "rounded-br-field": place === "end" && edge.last,
  });
}

type InnerParts = { head: ReactNode; headClass: string; time: ReactNode };

function innerPartsOf(row: Exclude<InnerRow, { kind: "empty" }>): InnerParts {
  switch (row.kind) {
    case "work":
      return { head: row.name, headClass: INNER_NAME_CLASS, time: row.time };
    case "easy":
      return {
        head: <ThenLabel />,
        headClass: "text-left font-normal",
        time: <EasyTime time={row.time} />,
      };
    case "rest":
      return {
        head: <span className={QUIET_INK}>{REST_BETWEEN_ROUNDS_LABEL}</span>,
        headClass: "text-left font-normal",
        time: row.time,
      };
  }
}

function InnerStep({ row, edge }: { row: InnerRow; edge: GroupEdge }) {
  if (row.kind === "empty") {
    return (
      <tr>
        <td
          className={cn(
            TABLE_CELL_CLASS,
            innerCellClass(edge, "lead"),
            innerCellClass(edge, "end"),
          )}
          colSpan={2}
        >
          <span className={QUIET_INK}>{NO_EXERCISES_TEXT}</span>
        </td>
      </tr>
    );
  }
  const parts = innerPartsOf(row);

  return (
    <tr data-parity="segment-row">
      <th
        className={cn(
          TABLE_CELL_CLASS,
          parts.headClass,
          innerCellClass(edge, "lead"),
        )}
        scope="row"
      >
        {parts.head}
      </th>
      <td
        className={cn(
          TABLE_CELL_CLASS,
          TIME_COLUMN_CLASS,
          TIME_CLASS,
          innerCellClass(edge, "end"),
        )}
      >
        {parts.time}
      </td>
    </tr>
  );
}

function RoundsRow({
  row: { rounds, total, intensity },
}: {
  row: Extract<SegmentRow, { kind: "rounds" }>;
}) {
  return (
    <tr data-parity="segment-row">
      <th
        className={cn(
          TABLE_CELL_CLASS,
          "text-left text-base font-normal text-text-secondary tabular-nums",
        )}
        colSpan={2}
        scope="rowgroup"
      >
        <span className="inline-flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span>
            <span className="font-semibold text-text-primary">
              {counted(rounds, "round")}
            </span>
            {` · ${total}`}
          </span>
          <span className="sr-only">, intensity </span>
          <IntensityValue intensity={intensity} />
        </span>
      </th>
    </tr>
  );
}

type SteadyRowProps = {
  row: Extract<SegmentRow, { kind: "steady" }>;
  columns: Columns;
};

function SteadyRow({ row: { time, intensity }, columns }: SteadyRowProps) {
  return (
    <tr data-parity="segment-row">
      <th
        className={cn(
          TABLE_CELL_CLASS,
          "text-left text-sm font-normal text-text-secondary",
        )}
        scope="row"
      >
        {SEGMENT_KIND_LABELS.steady}
      </th>
      <td className={cn(TABLE_CELL_CLASS, TIME_COLUMN_CLASS, TIME_CLASS)}>
        {time}
      </td>
      {columns.effort !== null && (
        <td className={cn(TABLE_CELL_CLASS, columns.effort)}>
          <IntensityValue intensity={intensity} />
        </td>
      )}
    </tr>
  );
}

/** Only a steady segment carries an effort of its own; an interval block states its one effort in the rounds line. */
function columnsOf(
  layout: SegmentTableProps["layout"],
  rows: readonly SegmentRow[],
): Columns {
  const hasSteadyRow = rows.some((row) => row.kind === "steady");

  return { effort: hasSteadyRow ? EFFORT_COLUMN_CLASS[layout.effort] : null };
}

export function SegmentTable({ caption, rows, layout }: SegmentTableProps) {
  const columns = columnsOf(layout, rows);
  const inner = rows.filter(isInner);

  return (
    <table className="w-full border-separate border-spacing-0">
      <caption className="sr-only">{caption}</caption>
      <thead className={cn({ "sr-only": layout.heads === "hidden" })}>
        <tr>
          <th
            className={cn(
              TABLE_HEAD_CLASS,
              "border-b border-border-subtle text-left",
            )}
            scope="col"
          >
            <span className="sr-only">Step</span>
          </th>
          <th
            className={cn(
              TABLE_HEAD_CLASS,
              "border-b border-border-subtle",
              TIME_COLUMN_CLASS,
            )}
            scope="col"
          >
            Time
          </th>
          {columns.effort !== null && (
            <th
              className={cn(
                TABLE_HEAD_CLASS,
                "border-b border-border-subtle text-left",
                columns.effort,
              )}
              scope="col"
            >
              Effort
            </th>
          )}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          if (row.kind === "steady") {
            return <SteadyRow columns={columns} key={row.key} row={row} />;
          }
          if (row.kind === "rounds")
            return <RoundsRow key={row.key} row={row} />;
          const index = inner.indexOf(row);
          const edge = { first: index === 0, last: index === inner.length - 1 };

          return <InnerStep edge={edge} key={row.key} row={row} />;
        })}
      </tbody>
    </table>
  );
}
