import type { CardioIntensity } from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { cn } from "~/shared/design-system/lib";

import { IntensityValue } from "./intensity-value";
import { TABLE_CELL_CLASS, TABLE_HEAD_CLASS } from "./set-table";

export type SegmentHeads = "shown" | "hidden";

/** `wide` on a phone when the day holds Moderate, the widest intensity word. */
export type EffortColumn = "narrow" | "wide";

const EFFORT_COLUMN_CLASS: Record<EffortColumn, string> = {
  narrow: "w-14 @3xl:w-40",
  wide: "w-22 @3xl:w-40",
};

const TIME_COLUMN_CLASS = "w-19 pr-3 text-right @3xl:w-22";

type SegmentTableProps = {
  caption: string;
  minutes: number;
  intensity: CardioIntensity;
  layout: { heads: SegmentHeads; effort: EffortColumn };
};

/** A steady segment's one row: its minutes and its intensity. */
export function SegmentTable({
  caption,
  minutes,
  intensity,
  layout,
}: SegmentTableProps) {
  const effortColumn = EFFORT_COLUMN_CLASS[layout.effort];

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
          <th
            className={cn(
              TABLE_HEAD_CLASS,
              "border-b border-border-subtle text-left",
              effortColumn,
            )}
            scope="col"
          >
            Effort
          </th>
        </tr>
      </thead>
      <tbody>
        <tr data-parity="segment-row">
          <th
            className={cn(
              TABLE_CELL_CLASS,
              "text-left text-sm font-normal text-text-secondary",
            )}
            scope="row"
          >
            Steady
          </th>
          <td
            className={cn(
              TABLE_CELL_CLASS,
              TIME_COLUMN_CLASS,
              "text-base font-semibold whitespace-nowrap text-text-primary tabular-nums",
            )}
          >
            {`${minutes} min`}
          </td>
          <td className={cn(TABLE_CELL_CLASS, effortColumn)}>
            <IntensityValue intensity={intensity} />
          </td>
        </tr>
      </tbody>
    </table>
  );
}
