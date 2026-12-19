import { CornerDownRight } from "lucide-react";
import type { ReactNode } from "react";

import type { CardioIntensity } from "~/bounded-contexts/programs/training-programs/public/program-editing";
import type { DocumentWording } from "~/bounded-contexts/programs/training-programs/public/document-wording-sheet";
import { cn } from "~/shared/design-system/lib";

import {
  DOCUMENT_CELL_CLASS,
  TABLE_CELL_CLASS,
  TABLE_HEAD_CLASS,
} from "./day-layout";
import { useDocumentWording } from "./document-wording";
import { IntensityValue } from "./intensity-value";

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

export type SegmentSize = "viewer" | "document";

/** `wide` on a phone when the day holds Moderate, the widest intensity word. */
export type EffortColumn = "narrow" | "wide";

const EFFORT_COLUMN_CLASS: Record<EffortColumn, string> = {
  narrow: "w-14 @3xl:w-40",
  wide: "w-22 @3xl:w-40",
};

const TIME_COLUMN_CLASS = "w-19 pr-3 text-right @3xl:w-22";
const TIME_CLASS =
  "font-semibold whitespace-nowrap text-text-primary tabular-nums";
const QUIET_INK = "text-text-secondary";
const INNER_NAME_CLASS = "text-left font-medium text-text-primary";
const INNER_LEAD_CLASS =
  "relative pl-[1.6em] before:absolute before:bottom-0 before:left-[0.55em] before:w-0.5 before:bg-text-primary";

type SizeClasses = {
  table: string;
  cell: string;
  time: string;
  quiet: string;
  lead: string;
  rounds: string;
};

const SIZE_CLASSES: Record<SegmentSize, SizeClasses> = {
  viewer: {
    table: "",
    cell: TABLE_CELL_CLASS,
    time: "text-base",
    quiet: "text-sm",
    lead: "text-base",
    rounds: "text-base",
  },
  document: {
    table: "text-document-table",
    cell: cn(DOCUMENT_CELL_CLASS, "p-0"),
    time: "",
    quiet: "",
    lead: "",
    rounds: "",
  },
};

/** The viewer chooses whether to show the column heads and how wide the effort column is; the printed table never shows its heads. */
type SegmentTableLayout =
  | { size: "viewer"; heads: SegmentHeads; effort: EffortColumn }
  | { size: "document" };

type SegmentTableProps = {
  caption: string;
  rows: readonly SegmentRow[];
  layout: SegmentTableLayout;
};

/** Only a steady segment carries an effort of its own; an interval block states its one effort in the rounds line. */
type Columns = { time: string; effort: string | null };

const DOCUMENT_COLUMNS: Columns = {
  time: "pr-[0.6em] text-right sheet:w-[5em] sheet:pr-[0.9em]",
  effort: "sheet:w-[7em]",
};

type RowProps = { columns: Columns; size: SegmentSize };

type InnerRow = Extract<
  SegmentRow,
  { kind: "work" | "easy" | "empty" | "rest" }
>;
type GroupEdge = { first: boolean; last: boolean };
type CellPlace = "lead" | "end";

function isInner(row: SegmentRow): row is InnerRow {
  return (
    row.kind === "work" ||
    row.kind === "easy" ||
    row.kind === "empty" ||
    row.kind === "rest"
  );
}

export function ThenLabel({ size = "viewer" }: { size?: SegmentSize }) {
  const { cardio } = useDocumentWording();

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5",
        QUIET_INK,
        SIZE_CLASSES[size].quiet,
      )}
    >
      <CornerDownRight aria-hidden="true" className="size-4" />
      {cardio.then}
    </span>
  );
}

/** An easy stretch between exercises: its time, then "easy" in the quiet ink. */
export function EasyTime({
  time,
  size = "viewer",
}: {
  time: ReactNode;
  size?: SegmentSize;
}) {
  const { cardio } = useDocumentWording();

  return (
    <>
      {time}{" "}
      <span className={cn("font-normal", QUIET_INK, SIZE_CLASSES[size].quiet)}>
        {cardio.easy}
      </span>
    </>
  );
}

/** The inner steps of an interval block share one tinted, rounded group. */
function innerCellClass(
  edge: GroupEdge,
  place: CellPlace,
  size: SegmentSize,
): string {
  return cn("bg-surface-subtle", {
    "border-t border-border-subtle": !edge.first,
    [cn(INNER_LEAD_CLASS, SIZE_CLASSES[size].lead)]: place === "lead",
    "before:top-0": place === "lead" && edge.first,
    "before:-top-px": place === "lead" && !edge.first,
    "rounded-tl-field": place === "lead" && edge.first,
    "rounded-bl-field": place === "lead" && edge.last,
    "rounded-tr-field": place === "end" && edge.first,
    "rounded-br-field": place === "end" && edge.last,
  });
}

type InnerParts = { head: ReactNode; headClass: string; time: ReactNode };

function innerPartsOf(
  row: Exclude<InnerRow, { kind: "empty" }>,
  size: SegmentSize,
  cardio: DocumentWording["cardio"],
): InnerParts {
  switch (row.kind) {
    case "work":
      return { head: row.name, headClass: INNER_NAME_CLASS, time: row.time };
    case "easy":
      return {
        head: <ThenLabel size={size} />,
        headClass: "text-left font-normal",
        time: <EasyTime size={size} time={row.time} />,
      };
    case "rest":
      return {
        head: (
          <span className={cn(QUIET_INK, SIZE_CLASSES[size].quiet)}>
            {cardio.restBetweenRounds}
          </span>
        ),
        headClass: "text-left font-normal",
        time: row.time,
      };
  }
}

function InnerStep({
  row,
  edge,
  columns,
  size,
}: RowProps & { row: InnerRow; edge: GroupEdge }) {
  const classes = SIZE_CLASSES[size];
  const { cardio } = useDocumentWording();
  if (row.kind === "empty") {
    return (
      <tr>
        <td
          className={cn(
            classes.cell,
            innerCellClass(edge, "lead", size),
            innerCellClass(edge, "end", size),
          )}
          colSpan={2}
        >
          <span className={cn(QUIET_INK, classes.quiet)}>
            {cardio.noExercises}
          </span>
        </td>
      </tr>
    );
  }
  const parts = innerPartsOf(row, size, cardio);

  return (
    <tr>
      <th
        className={cn(
          classes.cell,
          parts.headClass,
          innerCellClass(edge, "lead", size),
        )}
        scope="row"
      >
        {parts.head}
      </th>
      <td
        className={cn(
          classes.cell,
          columns.time,
          TIME_CLASS,
          classes.time,
          innerCellClass(edge, "end", size),
        )}
      >
        {parts.time}
      </td>
    </tr>
  );
}

function RoundsRow({
  row: { rounds, total, intensity },
  size,
}: {
  row: Extract<SegmentRow, { kind: "rounds" }>;
  size: SegmentSize;
}) {
  const classes = SIZE_CLASSES[size];
  const line = useDocumentWording().cardio.roundsLine(rounds, total);

  return (
    <tr>
      <th
        className={cn(
          classes.cell,
          "text-left font-normal text-text-secondary tabular-nums",
          classes.rounds,
        )}
        colSpan={2}
        scope="rowgroup"
      >
        <span className="inline-flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span>
            <span className="font-semibold text-text-primary">
              {line.rounds}
            </span>
            {line.total}
          </span>
          <span className="sr-only">{line.intensity}</span>
          <IntensityValue intensity={intensity} size={size} />
        </span>
      </th>
    </tr>
  );
}

function SteadyRow({
  row: { time, intensity },
  columns,
  size,
}: RowProps & { row: Extract<SegmentRow, { kind: "steady" }> }) {
  const classes = SIZE_CLASSES[size];
  const { cardio } = useDocumentWording();

  return (
    <tr>
      <th
        className={cn(
          classes.cell,
          "text-left font-normal",
          QUIET_INK,
          classes.quiet,
        )}
        scope="row"
      >
        {cardio.kinds.steady}
      </th>
      <td className={cn(classes.cell, columns.time, TIME_CLASS, classes.time)}>
        {time}
      </td>
      {columns.effort !== null && (
        <td className={cn(classes.cell, columns.effort)}>
          <IntensityValue intensity={intensity} size={size} />
        </td>
      )}
    </tr>
  );
}

function columnsOf(
  layout: SegmentTableLayout,
  rows: readonly SegmentRow[],
): Columns {
  const base: Columns =
    layout.size === "document"
      ? DOCUMENT_COLUMNS
      : { time: TIME_COLUMN_CLASS, effort: EFFORT_COLUMN_CLASS[layout.effort] };

  return rows.some((row) => row.kind === "steady")
    ? base
    : { ...base, effort: null };
}

export function SegmentTable({ caption, rows, layout }: SegmentTableProps) {
  const { size } = layout;
  const columns = columnsOf(layout, rows);
  const headsHidden = layout.size === "document" || layout.heads === "hidden";
  const inner = rows.filter(isInner);
  const { cardio } = useDocumentWording();

  return (
    <table
      className={cn(
        "w-full border-separate border-spacing-0",
        SIZE_CLASSES[size].table,
      )}
    >
      <caption className="sr-only">{caption}</caption>
      <thead className={cn({ "sr-only": headsHidden })}>
        <tr>
          <th
            className={cn(
              TABLE_HEAD_CLASS,
              "border-b border-border-subtle text-left",
            )}
            scope="col"
          >
            <span className="sr-only">{cardio.heads.step}</span>
          </th>
          <th
            className={cn(
              TABLE_HEAD_CLASS,
              "border-b border-border-subtle",
              columns.time,
            )}
            scope="col"
          >
            {cardio.heads.time}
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
              {cardio.heads.effort}
            </th>
          )}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          if (row.kind === "steady") {
            return (
              <SteadyRow
                columns={columns}
                key={row.key}
                row={row}
                size={size}
              />
            );
          }
          if (row.kind === "rounds") {
            return <RoundsRow key={row.key} row={row} size={size} />;
          }
          const index = inner.indexOf(row);
          const edge = { first: index === 0, last: index === inner.length - 1 };

          return (
            <InnerStep
              columns={columns}
              edge={edge}
              key={row.key}
              row={row}
              size={size}
            />
          );
        })}
      </tbody>
    </table>
  );
}
